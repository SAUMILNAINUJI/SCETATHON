import React, { useState } from 'react';
import { useParams, useNavigate, Navigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, AlertTriangle, ThumbsUp, MapPin } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { Card, Button, SkeletonLoader, ErrorState } from '../../components/ui';
import { apiClient } from '../../services/apiClient';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

const FACES = [
  { key: 'sad', emoji: '😞', label: 'Poor' },
  { key: 'neutral', emoji: '😐', label: 'Okay' },
  { key: 'happy', emoji: '😊', label: 'Clean' },
];

export function LocationDetected() {
  const { qrCode } = useParams();
  const { user, loading } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [rated, setRated] = useState('');

  const scanQ = useQuery({
    queryKey: ['scan', qrCode],
    queryFn: () => apiClient.get(`/resources/scan/${encodeURIComponent(qrCode)}`).then((r) => r.data),
    enabled: Boolean(user && qrCode),
  });

  if (loading) return <div className="p-6 max-w-xl mx-auto"><SkeletonLoader rows={4} /></div>;
  if (!user) return <Navigate to={`/login?next=/s/${encodeURIComponent(qrCode)}`} replace />;
  if (scanQ.isLoading) return <AppShell title="Location detected"><SkeletonLoader rows={4} /></AppShell>;
  if (scanQ.isError) return <AppShell title="Location detected"><ErrorState message="QR not recognised" onRetry={scanQ.refetch} /></AppShell>;

  const { resource, lastCleaned, cleanedBy, score, openIssues } = scanQ.data;
  localStorage.setItem('iswachh_last_zone', resource._id);

  const handleRate = async (faceKey) => {
    setRated(faceKey);
    await apiClient.post('/ratings', { resourceId: resource._id, block: resource.block, rating: faceKey });
    qc.invalidateQueries({ queryKey: ['scan', qrCode] });
    showToast('Thank you for rating!', 'success');
  };

  const handleUpvote = async (id) => {
    await apiClient.post(`/complaints/${id}/upvote`);
    qc.invalidateQueries({ queryKey: ['scan', qrCode] });
    showToast('+1 added to issue', 'success');
  };

  return (
    <AppShell title="Location detected">
      <div className="max-w-xl mx-auto space-y-5">
        <div className="p-5 rounded-3xl bg-gradient-to-br from-[#064E3B] via-[#059669] to-[#0D9488] text-white flex items-center gap-3">
          <button type="button" onClick={() => navigate(-1)} className="w-10 h-10 rounded-full bg-white/15 flex items-center justify-center cursor-pointer">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h2 className="text-lg font-bold font-[Poppins]">Location detected</h2>
            <p className="text-xs text-emerald-100">Scanned just now</p>
          </div>
        </div>

        <Card className="p-6 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-50 text-[#059669] flex items-center justify-center">
            <MapPin className="w-7 h-7" />
          </div>
          <div>
            <h3 className="text-xl font-bold text-[#0F172A]">{resource.name}</h3>
            <p className="text-xs text-slate-500 mt-1">
              {resource.block} • {resource.floor} {resource.roomNumber ? `• Room ${resource.roomNumber}` : ''} • {resource.type}
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 text-center">
            <div>
              <p className="text-sm font-bold text-[#0F172A]">{new Date(lastCleaned).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
              <p className="text-[11px] text-slate-500">Last cleaned</p>
            </div>
            <div>
              <p className="text-sm font-bold text-[#0F172A]">{cleanedBy}</p>
              <p className="text-[11px] text-slate-500">Cleaned by</p>
            </div>
            <div>
              <p className="text-sm font-bold text-[#059669]">{score}</p>
              <p className="text-[11px] text-slate-500">Score</p>
            </div>
          </div>
        </Card>

        <div className="space-y-2.5">
          <h4 className="text-sm font-semibold text-[#0F172A]">How clean is it right now?</h4>
          <div className="grid grid-cols-3 gap-3">
            {FACES.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => handleRate(f.key)}
                className={`min-h-[76px] rounded-2xl border bg-white flex flex-col items-center justify-center gap-1 cursor-pointer ${
                  rated === f.key ? 'border-[#059669] bg-emerald-50 ring-2 ring-[#059669]/30' : 'border-slate-200'
                }`}
              >
                <span className="text-3xl">{f.emoji}</span>
                <span className="text-xs font-medium text-slate-700">{f.label}</span>
              </button>
            ))}
          </div>
        </div>

        <Button variant="danger" size="lg" className="w-full" onClick={() => navigate(`/campus/report?zoneId=${resource._id}&locked=1`)}>
          <AlertTriangle className="w-5 h-5" /> Report a problem here
        </Button>

        {openIssues.length > 0 && (
          <div className="space-y-2.5">
            <h4 className="text-sm font-semibold text-[#0F172A]">Open issues here</h4>
            {openIssues.map((issue) => (
              <Card key={issue._id} className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">{issue.title}</p>
                  <p className="text-xs text-slate-500">Reported by {issue.upvotes || 1} people</p>
                </div>
                <Button size="sm" variant="secondary" onClick={() => handleUpvote(issue._id)}>
                  <ThumbsUp className="w-3.5 h-3.5 text-[#059669]" /> +1
                </Button>
              </Card>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
