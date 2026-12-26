import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, RotateCcw, User } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { Card, Button, Badge, Stepper, Modal } from '../../components/ui';
import { dataService } from '../../services/dataService';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

const TIMELINE_STEPS = ['open', 'assigned', 'in_progress', 'resolved', 'closed'];

export function CampusTrack() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { showToast } = useToast();
  const [complaints, setComplaints] = useState(() => dataService.getComplaints());
  const [reopenTarget, setReopenTarget] = useState(null);
  const [reason, setReason] = useState('');
  const users = dataService.getUsers();

  const handleClose = (c) => {
    setComplaints([...dataService.closeOrReopenComplaint(c.id, 'close', '', user)]);
    showToast('Marked as fixed and closed!', 'success');
  };

  const handleReopenSubmit = (e) => {
    e.preventDefault();
    if (!reopenTarget || !reason.trim()) return;
    setComplaints([...dataService.closeOrReopenComplaint(reopenTarget.id, 'reopen', reason, user)]);
    setReopenTarget(null);
    setReason('');
    showToast('Complaint reopened', 'warning');
  };

  return (
    <AppShell title={t('nav.track')}>
      <div className="max-w-2xl mx-auto space-y-4">
        {complaints.slice(0, 10).map((c) => {
          const worker = users.find((u) => u.id === c.assignedTo);
          const stepIndex = Math.max(0, TIMELINE_STEPS.indexOf(c.status === 'verified' ? 'closed' : c.status));
          return (
            <Card key={c.id} className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-slate-500">{c.id} • {c.block}</p>
                  <h3 className="text-base font-semibold text-[#0F172A]">{c.title}</h3>
                </div>
                <Badge tone={c.status === 'open' ? 'danger' : c.status === 'closed' || c.status === 'resolved' ? 'success' : 'warning'}>
                  {c.status}
                </Badge>
              </div>

              <Stepper
                steps={['Open', 'Assigned', 'In Progress', 'Resolved', 'Closed']}
                currentStep={stepIndex}
              />

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <User className="w-4 h-4 text-[#047857]" />
                  Assigned: {worker ? worker.name : 'Pending assignment'}
                </span>
                {c.upvotes > 1 && <Badge tone="emerald">+{c.upvotes} votes</Badge>}
              </div>

              {(c.beforePhoto || c.afterPhoto) && (
                <div className="grid grid-cols-2 gap-3">
                  {c.beforePhoto && (
                    <div>
                      <p className="text-[11px] text-slate-500 mb-1">Before</p>
                      <img src={c.beforePhoto} alt="Before" className="w-full h-28 object-cover rounded-xl border border-slate-200" />
                    </div>
                  )}
                  {c.afterPhoto && (
                    <div>
                      <p className="text-[11px] text-slate-500 mb-1">After</p>
                      <img src={c.afterPhoto} alt="After" className="w-full h-28 object-cover rounded-xl border border-slate-200" />
                    </div>
                  )}
                </div>
              )}

              {c.status === 'resolved' && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button size="sm" onClick={() => handleClose(c)}>
                    <CheckCircle2 className="w-4 h-4" /> Yes, fixed
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => setReopenTarget(c)}>
                    <RotateCcw className="w-4 h-4" /> Reopen
                  </Button>
                </div>
              )}
            </Card>
          );
        })}
      </div>

      <Modal open={Boolean(reopenTarget)} onClose={() => setReopenTarget(null)} title="Reopen Complaint">
        <form onSubmit={handleReopenSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Reason for reopening</label>
            <textarea
              required
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain what still needs attention..."
              className="w-full p-3 rounded-xl border border-slate-300 text-sm"
            />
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
