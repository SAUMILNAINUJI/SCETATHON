import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { QrCode, MapPin } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { Card, Button } from '../../components/ui';
import { QrScanner } from '../../components/shared/QrScanner';
import { dataService } from '../../services/dataService';
import { useToast } from '../../context/ToastContext';

export function CampusScan() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const zones = dataService.getZones();
  const [scannerOpen, setScannerOpen] = useState(true);
  const [selectedZoneId, setSelectedZoneId] = useState(zones[0]?.id || '');

  const validateZoneQR = (code) => {
    const match = zones.find((z) => z.qrCode === code || z.id === code);
    if (!match) return { ok: false, message: 'QR not recognised' };
    return { ok: true, value: match };
  };

  const handleScanned = (zone) => {
    setScannerOpen(false);
    localStorage.setItem('iswachh_last_zone', zone.id);
    showToast(`Scanned ${zone.name}`, 'success');
    navigate(`/campus/report?zoneId=${zone.id}`);
  };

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
        <Card className="space-y-4 text-center">
          <Button size="lg" className="w-full" onClick={() => setScannerOpen(true)}>
            <QrCode className="w-5 h-5" /> Open Camera QR Scanner
          </Button>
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
            <Button type="submit" variant="secondary" className="w-full">
              Continue to Report
            </Button>
          </form>
        </Card>
      </div>

      <QrScanner
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        validateCode={validateZoneQR}
        onScan={handleScanned}
      />
    </AppShell>
  );
}
