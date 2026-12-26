import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  X,
  Flashlight,
  RefreshCw,
  ImageUp,
  CheckCircle2,
  XCircle,
  CameraOff,
  ShieldAlert,
} from 'lucide-react';
import { Button } from '../ui/Button';

export function QrScanner({ open, onClose, onScan, validateCode }) {
  const [status, setStatus] = useState('requesting'); // requesting | scanning | denied | no_camera | success | wrong_code
  const [errorMsg, setErrorMsg] = useState('');
  const [cameras, setCameras] = useState([]);
  const [camIndex, setCamIndex] = useState(0);
  const [torchOn, setTorchOn] = useState(false);

  const scannerRef = useRef(null);
  const isRunningRef = useRef(false);
  const mountedRef = useRef(false);
  const fileInputRef = useRef(null);

  const safeStop = async () => {
    if (scannerRef.current && isRunningRef.current) {
      isRunningRef.current = false;
      try {
        await scannerRef.current.stop();
      } catch {
        // ignore stop errors on unmount
      }
    }
  };

  const handleDecoded = async (decodedText) => {
    await safeStop();
    const res = validateCode ? validateCode(decodedText) : { ok: true, value: decodedText };
    if (res.ok) {
      setStatus('success');
      if (navigator.vibrate) navigator.vibrate(150);
      setTimeout(() => {
        onScan?.(res.value ?? decodedText);
      }, 650);
    } else {
      setErrorMsg(res.message || 'QR not recognised');
      setStatus('wrong_code');
    }
  };

  const startCamera = async (cameraIdOrConfig) => {
    if (!mountedRef.current) return;
    setStatus('requesting');
    try {
      if (!scannerRef.current) {
        scannerRef.current = new Html5Qrcode('reusable-qr-reader');
      }
      await safeStop();
      await scannerRef.current.start(
        cameraIdOrConfig,
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (text) => {
          if (mountedRef.current) handleDecoded(text);
        },
        () => {}
      );
      if (mountedRef.current) {
        isRunningRef.current = true;
        setStatus('scanning');
      } else {
        await safeStop();
      }
    } catch (err) {
      if (!mountedRef.current) return;
      const msg = String(err || '').toLowerCase();
      if (msg.includes('permission') || msg.includes('notallowed')) {
        setStatus('denied');
      } else {
        setStatus('no_camera');
      }
    }
  };

  useEffect(() => {
    if (!open) return;
    mountedRef.current = true;

    Html5Qrcode.getCameras()
      .then((devices) => {
        if (!mountedRef.current) return;
        if (!devices || devices.length === 0) {
          setStatus('no_camera');
          return;
        }
        setCameras(devices);
        const backIdx = devices.findIndex((d) => /back|rear|environment/i.test(d.label));
        const idx = backIdx >= 0 ? backIdx : 0;
        setCamIndex(idx);
        startCamera(devices[idx].id);
      })
      .catch(() => {
        if (mountedRef.current) startCamera({ facingMode: 'environment' });
      });

    return () => {
      mountedRef.current = false;
      safeStop();
    };
  }, [open]);

  const handleSwitchCamera = async () => {
    if (cameras.length < 2) return;
    const next = (camIndex + 1) % cameras.length;
    setCamIndex(next);
    await startCamera(cameras[next].id);
  };

  const handleToggleTorch = async () => {
    try {
      const track = scannerRef.current?.getRunningTrackCapabilities?.();
      if (track?.torch) {
        await scannerRef.current.applyVideoConstraints({ advanced: [{ torch: !torchOn }] });
        setTorchOn((t) => !t);
      }
    } catch {
      // torch not supported on this device
    }
  };

  const handleUploadFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      if (!scannerRef.current) {
        scannerRef.current = new Html5Qrcode('reusable-qr-reader');
      }
      const text = await scannerRef.current.scanFile(file, true);
      await handleDecoded(text);
    } catch {
      setErrorMsg('QR not recognised');
      setStatus('wrong_code');
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 text-white flex flex-col">
      {/* Top Controls */}
      <div className="flex items-center justify-between p-4 z-10">
        <span className="text-sm font-semibold">Scan Zone QR Code</span>
        <button
          type="button"
          onClick={() => {
            safeStop();
            onClose?.();
          }}
          className="min-w-[44px] min-h-[44px] rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
          aria-label="Close scanner"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Camera Viewport */}
      <div className="relative flex-1 flex items-center justify-center overflow-hidden px-4">
        <div id="reusable-qr-reader" className="w-full max-w-md rounded-2xl overflow-hidden" />

        {status === 'scanning' && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="w-60 h-60 rounded-3xl border-2 border-[#16A34A] relative overflow-hidden shadow-[0_0_0_9999px_rgba(2,6,23,0.55)]">
              <div className="absolute inset-x-2 h-0.5 bg-[#16A34A] animate-bounce top-1/2" />
            </div>
          </div>
        )}

        {status === 'requesting' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/80 gap-2">
            <div className="w-8 h-8 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin" />
            <p className="text-sm text-slate-300">Requesting camera permission...</p>
          </div>
        )}

        {status === 'denied' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/90 p-6 text-center max-w-sm mx-auto gap-3">
            <ShieldAlert className="w-10 h-10 text-[#D97706]" />
            <h3 className="text-base font-semibold">Camera Permission Denied</h3>
            <p className="text-xs text-slate-300">
              Open your browser site settings, allow Camera access for this site, and reload.
            </p>
          </div>
        )}

        {status === 'no_camera' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/90 p-6 text-center max-w-sm mx-auto gap-3">
            <CameraOff className="w-10 h-10 text-slate-400" />
            <h3 className="text-base font-semibold">No Camera Detected</h3>
            <p className="text-xs text-slate-300">Upload a QR image below or close to choose manually.</p>
          </div>
        )}

        {status === 'success' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-emerald-950/90 gap-3">
            <CheckCircle2 className="w-14 h-14 text-[#16A34A]" />
            <p className="text-base font-semibold">QR Verified!</p>
          </div>
        )}

        {status === 'wrong_code' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-red-950/90 p-6 text-center gap-4">
            <XCircle className="w-12 h-12 text-[#DC2626]" />
            <p className="text-base font-semibold">{errorMsg}</p>
            <Button
              variant="secondary"
              onClick={() => startCamera(cameras[camIndex]?.id || { facingMode: 'environment' })}
            >
              Scan again
            </Button>
          </div>
        )}
      </div>

      {/* Bottom Controls */}
      <div className="p-4 flex items-center justify-center gap-3 z-10">
        <Button variant="secondary" size="sm" onClick={handleToggleTorch}>
          <Flashlight className="w-4 h-4" /> Torch
        </Button>
        {cameras.length > 1 && (
          <Button variant="secondary" size="sm" onClick={handleSwitchCamera}>
            <RefreshCw className="w-4 h-4" /> Switch
          </Button>
        )}
        <Button variant="secondary" size="sm" onClick={() => fileInputRef.current?.click()}>
          <ImageUp className="w-4 h-4" /> Upload QR
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleUploadFile}
          className="hidden"
        />
      </div>
    </div>
  );
}
