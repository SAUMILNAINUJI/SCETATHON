import { useEffect, useId, useRef, useState } from 'react'
import { CameraOff, Flashlight, FlashlightOff, X } from 'lucide-react'
import { Html5Qrcode } from 'html5-qrcode'

function getScannerErrorMessage(error) {
  const name = error?.name || ''
  const text = String(error?.message || error || '')
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || /permission/i.test(text)) {
    return 'Camera permission was denied. Allow camera access in your browser settings, or choose the place from the list below.'
  }
  if (name === 'NotFoundError' || /not found|no video|device/i.test(text)) {
    return 'No camera was found on this device. Choose the place from the list below.'
  }
  return 'Could not start the camera right now. Choose the place from the list below.'
}

export default function ResourceQrScanner({ onScan, onClose }) {
  const onScanRef = useRef(onScan)
  const scannerRef = useRef(null)
  const torchRef = useRef(false)
  const scannerId = `qr-${useId().replaceAll(':', '')}`
  const [status, setStatus] = useState('starting')
  const [error, setError] = useState('')
  const [torchSupported, setTorchSupported] = useState(false)
  const [torchOn, setTorchOn] = useState(false)

  useEffect(() => {
    onScanRef.current = onScan
  }, [onScan])

  useEffect(() => {
    let active = true
    let delivered = false
    const scanner = new Html5Qrcode(scannerId, { verbose: false })
    scannerRef.current = scanner

    async function stopScanner() {
      try {
        if (scanner.isScanning) {
          await scanner.stop()
        }
      } catch {
        // Ignore stop errors during teardown
      }
      try {
        scanner.clear()
      } catch {
        // Ignore clear errors during teardown
      }
    }

    async function start() {
      try {
        setStatus('starting')
        setError('')
        const config = {
          fps: 10,
          qrbox: { width: 220, height: 220 },
          aspectRatio: 1,
        }
        const handleDecode = (decodedText) => {
          if (delivered || !active) return
          delivered = true
          stopScanner().finally(() => {
            if (active) onScanRef.current?.(decodedText)
          })
        }

        try {
          await scanner.start({ facingMode: 'environment' }, config, handleDecode, () => {})
        } catch (primaryError) {
          if (primaryError?.name === 'NotAllowedError' || primaryError?.name === 'PermissionDeniedError') {
            throw primaryError
          }
          const cameras = await Html5Qrcode.getCameras()
          if (!cameras.length) throw primaryError
          await scanner.start(cameras[0].id, config, handleDecode, () => {})
        }

        if (!active) {
          await stopScanner()
          return
        }

        setStatus('scanning')
        try {
          const capabilities = scanner.getRunningTrackCapabilities?.()
          if (capabilities?.torch) setTorchSupported(true)
        } catch {
          setTorchSupported(false)
        }
      } catch (startError) {
        if (!active) return
        setStatus('error')
        setError(getScannerErrorMessage(startError))
      }
    }

    start()

    return () => {
      active = false
      stopScanner()
      scannerRef.current = null
    }
  }, [scannerId])

  async function toggleTorch() {
    const scanner = scannerRef.current
    if (!scanner || !torchSupported) return
    const nextState = !torchRef.current
    try {
      await scanner.applyVideoConstraints({ advanced: [{ torch: nextState }] })
      torchRef.current = nextState
      setTorchOn(nextState)
    } catch {
      setTorchSupported(false)
    }
  }

  return (
    <div className="qr-scanner-shell" role="region" aria-label="QR code scanner">
      <div className="qr-scanner-topbar">
        <span>Scan place QR code</span>
        <div className="qr-scanner-topbar-actions">
          {torchSupported && status === 'scanning' && (
            <button
              type="button"
              className={`qr-scanner-icon-btn ${torchOn ? 'qr-scanner-icon-btn-active' : ''}`}
              onClick={toggleTorch}
              aria-label={torchOn ? 'Turn off flashlight' : 'Turn on flashlight'}
            >
              {torchOn ? <FlashlightOff size={17} /> : <Flashlight size={17} />}
            </button>
          )}
          {onClose && (
            <button
              type="button"
              className="qr-scanner-icon-btn"
              onClick={onClose}
              aria-label="Close scanner"
            >
              <X size={18} />
            </button>
          )}
        </div>
      </div>

      {status === 'error' ? (
        <div className="qr-scanner-error" role="alert">
          <CameraOff size={26} />
          <p>{error}</p>
        </div>
      ) : (
        <div className="qr-scanner-viewport">
          <div id={scannerId} className="qr-scanner-feed" />
          <div className="qr-scanner-overlay" aria-hidden="true">
            <div className="qr-scanner-frame">
              <span className="qr-scan-line" />
            </div>
          </div>
          {status === 'starting' && (
            <div className="qr-scanner-loading" role="status">Starting camera…</div>
          )}
        </div>
      )}

      {status === 'scanning' && (
        <p className="qr-scanner-hint">Point your camera at the QR code on the wall.</p>
      )}
    </div>
  )
}
