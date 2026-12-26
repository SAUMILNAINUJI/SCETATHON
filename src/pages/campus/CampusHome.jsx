import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { QrCode, Clock, MapPin, AlertCircle, ArrowRight } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { Card, Button, Badge, SkeletonLoader, ErrorState } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { apiClient } from '../../services/apiClient';

const FACES = [
  { key: 'happy', emoji: '😊', label: 'Clean' },
  { key: 'neutral', emoji: '😐', label: 'Okay' },
  { key: 'sad', emoji: '😞', label: 'Needs Cleaning' },
];

export function CampusHome() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [rated, setRated] = useState('');

  const resQ = useQuery({ queryKey: ['cmp-resources'], queryFn: () => apiClient.get('/resources?limit=100').then((r) => r.data.items) });
  const cmpQ = useQuery({ queryKey: ['cmp-my-complaints'], queryFn: () => apiClient.get('/complaints?limit=5').then((r) => r.data.items), refetchInterval: 10000 });

  if (resQ.isLoading || cmpQ.isLoading) return <AppShell title={t('nav.home')}><SkeletonLoader rows={4} /></AppShell>;
  if (resQ.isError || cmpQ.isError) return <AppShell title={t('nav.home')}><ErrorState onRetry={() => { resQ.refetch(); cmpQ.refetch(); }} /></AppShell>;

  const zones = resQ.data || [];
  const lastZoneId = localStorage.getItem('iswachh_last_zone') || zones[0]?._id;
  const lastZone = zones.find((z) => z._id === lastZoneId) || zones[0];
  const myComplaints = cmpQ.data || [];

  const handleRate = async (faceKey) => {
    if (!lastZone) return;
    setRated(faceKey);
    await apiClient.post('/ratings', { resourceId: lastZone._id, block: lastZone.block, rating: faceKey });
    showToast('Thank you for rating cleanliness!', 'success');
  };

  return (
    <AppShell title={t('nav.home')}>
      <div className="max-w-2xl mx-auto space-y-5">
        <Card className="p-6 bg-gradient-to-br from-[#064E3B] via-[#059669] to-[#0D9488] text-white border-0 space-y-4">
          <div>
            <p className="text-emerald-100 text-sm">{t('campus.greeting')},</p>
            <h2 className="text-2xl font-bold font-[Poppins]">{user?.name}</h2>
          </div>
          <Button size="lg" variant="secondary" onClick={() => navigate('/campus/scan')} className="w-full min-h-[56px] text-base font-semibold text-[#059669]">
            <QrCode className="w-6 h-6" /> {t('campus.scanQr')}
          </Button>
        </Card>

        {lastZone && (
          <Card className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="p-2.5 rounded-xl bg-emerald-50 text-[#059669]"><MapPin className="w-5 h-5" /></div>
                <div>
                  <p className="text-xs text-slate-500">{t('campus.lastScanned')}</p>
                  <p className="text-base font-semibold text-[#0F172A]">{lastZone.name}</p>
                  <p className="text-xs text-slate-500">{lastZone.block} • {lastZone.floor}</p>
                </div>
              </div>
              <Badge tone="emerald">{lastZone.type}</Badge>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5"><Clock className="w-4 h-4 text-[#059669]" /> {t('campus.lastCleaned')}: {new Date(lastZone.updatedAt).toLocaleTimeString()}</span>
              <button type="button" onClick={() => navigate(`/campus/report?zoneId=${lastZone._id}`)} className="font-semibold text-[#059669] hover:underline cursor-pointer">
                Report issue →
              </button>
            </div>
          </Card>
        )}

        <Card className="space-y-3">
          <h3 className="text-base font-semibold">{t('campus.rateCleanliness')}</h3>
          <div className="grid grid-cols-3 gap-3">
            {FACES.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => handleRate(f.key)}
                className={`min-h-[76px] rounded-2xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                  rated === f.key ? 'border-[#059669] bg-emerald-50 ring-2 ring-[#059669]/30' : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <span className="text-3xl leading-none">{f.emoji}</span>
                <span className="text-xs font-medium text-slate-700">{f.label}</span>
              </button>
            ))}
          </div>
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold">{t('campus.myComplaints')}</h3>
            <button type="button" onClick={() => navigate('/campus/complaints')} className="text-xs font-semibold text-[#059669] inline-flex items-center gap-1 cursor-pointer">
              View all <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="space-y-2.5">
            {myComplaints.map((c) => (
              <div key={c._id} onClick={() => navigate('/campus/complaints')} className="p-3 rounded-xl border border-slate-200 hover:bg-slate-50 flex items-center justify-between gap-3 cursor-pointer">
                <div className="flex items-center gap-2.5 min-w-0">
                  <AlertCircle className="w-4 h-4 text-[#059669] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{c.title}</p>
                    <p className="text-xs text-slate-500">{c.block}</p>
                  </div>
                </div>
                <Badge tone={c.status === 'open' ? 'danger' : c.status === 'closed' || c.status === 'resolved' ? 'success' : 'warning'}>{c.status}</Badge>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </AppShell>
  );
}
