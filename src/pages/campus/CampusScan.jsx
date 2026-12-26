import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, MapPin } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { Card, Button } from '../../components/ui';
import { dataService } from '../../services/dataService';
import { useToast } from '../../context/ToastContext';

export function CampusScan() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const zones = dataService.getZones();
  const [cameraError, setCameraError] = useState(false);
  const [selectedZoneId, setSelectedZoneId] = useState(zones[0]?.id || '');
  const scannerRef = useRef(null);

  useEffect(() => {
    let mounted = true;
    const html5Qr = new Html5Qrcode('qr-reader');
    scannerRef.current = html5Qr;

    html5Qr
      .start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          if (!mounted) return;
          const match = zones.find((z) => z.qrCode === decodedText || z.id === decodedText);
          const targetId = match ? match.id : zones[0]?.id;
          localStorage.setItem('iswachh_last_zone', targetId);
          showToast(`Scanned ${match?.name || decodedText}`, 'success');
          html5Qr.stop().catch(() => {});
          navigate(`/campus/report?zoneId=${targetId}`);
        },
        () => {}
      )
      .catch(() => {
        if (mounted) setCameraError(true);
      });

    return () => {
      mounted = false;
      html5Qr.stop().catch(() => {});
    };
  }, []);

  const handleManualSelect = (e) => {
    e.preventDefault();
    if (!selectedZoneId) return;
    localStorage.setItem('iswachh_last_zone', selectedZoneId);
    showToast('Location selected', 'success');
    navigate(`/campus/report?zoneId=${selectedZoneId}`);
  };

  return (
    <AppShell title={t('nav.scan')}>
      <div className="max-w-xl mx-auto space-y-5">
        <Card className="space-y-4">
          <div className="flex items-center gap-2">
            <Camera className="w-5 h-5 text-[#047857]" />
            <h2 className="text-base font-semibold">Scan Zone QR Code</h2>
          </div>

          <div
            id="qr-reader"
            className="w-full min-h-[240px] rounded-2xl overflow-hidden bg-slate-900/5 border border-slate-200 flex items-center justify-center"
          />

          {cameraError && (
            <p className="text-xs text-[#D97706] bg-amber-50 border border-amber-200 rounded-xl p-3">
              Camera unavailable or permission denied. Use &ldquo;{t('campus.chooseLocation')}&rdquo; below.
            </p>
          )}
        </Card>

        <Card className="space-y-4">
          <div className="flex items-center gap-2">
            <MapPin className="w-5 h-5 text-[#047857]" />
            <h2 className="text-base font-semibold">{t('campus.chooseLocation')}</h2>
          </div>
          <form onSubmit={handleManualSelect} className="space-y-3">
            <select
              value={selectedZoneId}
              onChange={(e) => setSelectedZoneId(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-white text-sm"
            >
              {zones.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.block} • {z.name} ({z.floor})
                </option>
              ))}
            </select>
            <Button type="submit" className="w-full">
              Continue to Report
            </Button>
          </form>
        </Card>
      </div>
    </AppShell>
  );
}
