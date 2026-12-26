import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, RotateCcw, User } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { Card, Button, Badge, Stepper, Modal, SkeletonLoader, ErrorState, EmptyState } from '../../components/ui';
import { ComplaintPhotos } from '../../components/shared/ComplaintPhotos';
import { apiClient } from '../../services/apiClient';
import { useToast } from '../../context/ToastContext';

const TIMELINE_STEPS = ['open', 'assigned', 'in_progress', 'resolved', 'closed'];

export function CampusTrack() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [reopenTarget, setReopenTarget] = useState(null);
  const [reason, setReason] = useState('');

  const cmpQ = useQuery({ queryKey: ['cmp-track'], queryFn: () => apiClient.get('/complaints?limit=50').then((r) => r.data.items), refetchInterval: 10000 });

  if (cmpQ.isLoading) return <AppShell title={t('nav.track')}><SkeletonLoader rows={4} /></AppShell>;
  if (cmpQ.isError) return <AppShell title={t('nav.track')}><ErrorState onRetry={cmpQ.refetch} /></AppShell>;

  const complaints = cmpQ.data || [];

  const handleClose = async (c) => {
    await apiClient.patch(`/complaints/${c._id}/status`, { status: 'closed' });
    qc.invalidateQueries({ queryKey: ['cmp-track'] });
    showToast('Marked as fixed and closed!', 'success');
  };

  const handleReopenSubmit = async (e) => {
    e.preventDefault();
    if (!reopenTarget || !reason.trim()) return;
    await apiClient.patch(`/complaints/${reopenTarget._id}/status`, { status: 'open', reason });
    setReopenTarget(null);
    setReason('');
    qc.invalidateQueries({ queryKey: ['cmp-track'] });
    showToast('Complaint reopened', 'warning');
  };

  return (
    <AppShell title={t('nav.track')}>
      <div className="max-w-2xl mx-auto space-y-4">
        {complaints.length === 0 ? (
          <EmptyState title="No complaints reported yet" />
        ) : (
          complaints.map((c) => {
            const stepIndex = Math.max(0, TIMELINE_STEPS.indexOf(c.status === 'verified' ? 'closed' : c.status));
            return (
              <Card key={c._id} className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-500">{c.block} • {c.category}</p>
                    <h3 className="text-base font-semibold text-[#0F172A]">{c.title}</h3>
                  </div>
                  <Badge tone={c.status === 'open' ? 'danger' : c.status === 'closed' || c.status === 'resolved' ? 'success' : 'warning'}>{c.status}</Badge>
                </div>

                <Stepper steps={['Open', 'Assigned', 'In Progress', 'Resolved', 'Closed']} currentStep={stepIndex} />

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1.5"><User className="w-4 h-4 text-[#059669]" /> Assigned: {c.assignedTo ? 'Assigned' : 'Pending assignment'}</span>
                  {c.upvotes > 1 && <Badge tone="emerald">+{c.upvotes} votes</Badge>}
                </div>

                <ComplaintPhotos beforePhotoUrl={c.beforePhotoUrl} afterPhotoUrl={c.afterPhotoUrl} status={c.status} />

                {c.status === 'resolved' && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button size="sm" onClick={() => handleClose(c)}><CheckCircle2 className="w-4 h-4" /> Yes, fixed</Button>
                    <Button size="sm" variant="secondary" onClick={() => setReopenTarget(c)}><RotateCcw className="w-4 h-4" /> Reopen</Button>
                  </div>
                )}
              </Card>
            );
          })
        )}
      </div>

      <Modal open={Boolean(reopenTarget)} onClose={() => setReopenTarget(null)} title="Reopen Complaint">
        <form onSubmit={handleReopenSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Reason for reopening</label>
            <textarea required rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Explain what still needs attention..." className="w-full p-3 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setReopenTarget(null)}>Cancel</Button>
            <Button type="submit" variant="danger">Reopen</Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
