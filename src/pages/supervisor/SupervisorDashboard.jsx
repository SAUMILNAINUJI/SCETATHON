import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, AlertCircle, ClipboardList, XCircle } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { StatCard, Card, Badge, Button, Table, Modal, ErrorState } from '../../components/ui';
import { apiClient } from '../../services/apiClient';
import { useToast } from '../../context/ToastContext';

export function SupervisorDashboard() {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [reviewTask, setReviewTask] = useState(null);
  const [rejectReason, setRejectReason] = useState('');

  const tasksQ = useQuery({ queryKey: ['sup-tasks'], queryFn: () => apiClient.get('/tasks?limit=100').then((r) => r.data.items), refetchInterval: 10000 });
  const cmpQ = useQuery({ queryKey: ['sup-complaints'], queryFn: () => apiClient.get('/complaints?limit=100').then((r) => r.data.items), refetchInterval: 10000 });
  const conQ = useQuery({ queryKey: ['sup-contractors'], queryFn: () => apiClient.get('/users').then((r) => r.data.items.filter((u) => u.role === 'Contractor')) });

  if (tasksQ.isError || cmpQ.isError) return <AppShell title="Supervisor Operations"><ErrorState onRetry={() => { tasksQ.refetch(); cmpQ.refetch(); }} /></AppShell>;

  const tasks = tasksQ.data || [];
  const complaints = cmpQ.data || [];
  const contractors = conQ.data || [];
  const overdueTasks = tasks.filter((t) => t.status === 'pending' && t.priority === 'high');
  const completedForReview = tasks.filter((t) => t.status === 'completed');

  const handleAllocate = async (taskId, contractorId) => {
    await apiClient.patch(`/tasks/${taskId}/allocate`, { contractorId });
    qc.invalidateQueries({ queryKey: ['sup-tasks'] });
    showToast('Task allocated to contractor', 'success');
  };

  const handleApprove = async (task) => {
    await apiClient.patch(`/tasks/${task._id}/review`, { approved: true });
    setReviewTask(null);
    qc.invalidateQueries({ queryKey: ['sup-tasks'] });
    showToast('Task approved & verified', 'success');
  };

  const handleReject = async (e) => {
    e.preventDefault();
    if (!reviewTask || !rejectReason.trim()) return;
    const res = await apiClient.patch(`/tasks/${reviewTask._id}/review`, { approved: false, reason: rejectReason });
    setReviewTask(null);
    setRejectReason('');
    qc.invalidateQueries({ queryKey: ['sup-tasks'] });
    showToast(res.data.escalatedToAdmin ? 'Task rejected twice — ESCALATED TO ADMIN!' : 'Task rejected & returned', res.data.escalatedToAdmin ? 'danger' : 'warning');
  };

  const handleResolveComplaint = async (id) => {
    await apiClient.patch(`/complaints/${id}/status`, { status: 'verified' });
    qc.invalidateQueries({ queryKey: ['sup-complaints'] });
    showToast('Complaint verified', 'success');
  };

  return (
    <AppShell title="Supervisor Operations">
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard label="Pending Verification" value={completedForReview.length} icon={CheckCircle2} tone="emerald" />
          <StatCard label="Overdue / Urgent" value={overdueTasks.length} icon={ClipboardList} tone="warning" />
          <StatCard label="Open Complaints" value={complaints.filter((c) => c.status === 'open').length} icon={AlertCircle} tone="danger" />
        </div>

        <Card className="space-y-4">
          <h2 className="text-base font-semibold">Tasks Ready for Photo Verification</h2>
          <Table
            loading={tasksQ.isLoading}
            data={completedForReview}
            emptyTitle="No tasks awaiting verification"
            columns={[
              { key: 'title', label: 'Task' },
              { key: 'block', label: 'Block' },
              { key: 'status', label: 'Status', render: (r) => <Badge tone="emerald">{r.status}</Badge> },
              { key: 'actions', label: 'Verify', render: (r) => <Button size="sm" onClick={() => setReviewTask(r)}>Review Photos</Button> },
            ]}
          />
        </Card>

        <Card className="space-y-4">
          <h2 className="text-base font-semibold">Allocate Tasks &amp; Overdue Queue</h2>
          <Table
            loading={tasksQ.isLoading}
            data={tasks.slice(0, 10)}
            columns={[
              { key: 'title', label: 'Task' },
              { key: 'block', label: 'Block' },
              { key: 'priority', label: 'Priority', render: (r) => <Badge tone={r.priority === 'high' ? 'danger' : 'neutral'}>{r.priority}</Badge> },
              {
                key: 'contractor',
                label: 'Allocate Contractor',
                render: (r) => (
                  <select value={r.contractorId || ''} onChange={(e) => handleAllocate(r._id, e.target.value)} className="min-h-[38px] px-2.5 rounded-xl border border-slate-300 text-xs bg-white">
                    <option value="">Select contractor</option>
                    {contractors.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
                  </select>
                ),
              },
            ]}
          />
        </Card>

        <Card className="space-y-4">
          <h2 className="text-base font-semibold">Complaints in Your Block</h2>
          <Table
            loading={cmpQ.isLoading}
            data={complaints.filter((c) => c.status === 'open' || c.status === 'resolved').slice(0, 6)}
            emptyTitle="No open complaints"
            columns={[
              { key: 'title', label: 'Issue' },
              { key: 'block', label: 'Block' },
              { key: 'actions', label: 'Action', render: (r) => <Button size="sm" variant="secondary" onClick={() => handleResolveComplaint(r._id)}>Verify</Button> },
            ]}
          />
        </Card>
      </div>

      <Modal open={Boolean(reviewTask)} onClose={() => setReviewTask(null)} title={reviewTask ? `Verify: ${reviewTask.title}` : ''}>
        {reviewTask && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="p-2 rounded-xl border border-slate-200 text-center">
                <p className="text-xs font-medium text-slate-500 mb-1">Before Photo</p>
                {reviewTask.beforePhotoUrl ? <img src={reviewTask.beforePhotoUrl} alt="Before" className="w-full h-32 object-cover rounded-lg" /> : <div className="h-32 bg-slate-100 rounded-lg flex items-center justify-center text-xs text-slate-400">No photo</div>}
              </div>
              <div className="p-2 rounded-xl border border-slate-200 text-center">
                <p className="text-xs font-medium text-slate-500 mb-1">After Photo</p>
                {reviewTask.afterPhotoUrl ? <img src={reviewTask.afterPhotoUrl} alt="After" className="w-full h-32 object-cover rounded-lg" /> : <div className="h-32 bg-slate-100 rounded-lg flex items-center justify-center text-xs text-slate-400">No photo</div>}
              </div>
            </div>
            <Button className="w-full" onClick={() => handleApprove(reviewTask)}><CheckCircle2 className="w-4 h-4" /> Approve</Button>
            <form onSubmit={handleReject} className="pt-3 border-t border-slate-100 space-y-2">
              <label className="block text-xs font-semibold text-slate-600">Or Reject with Reason</label>
              <input type="text" required value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="e.g. Basin still has stains" className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm" />
              <Button type="submit" variant="danger" className="w-full"><XCircle className="w-4 h-4" /> Reject &amp; Return</Button>
            </form>
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
