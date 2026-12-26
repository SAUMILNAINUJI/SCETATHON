import React, { useState } from 'react';
import { CheckCircle2, AlertCircle, ClipboardList, XCircle } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { StatCard, Card, Badge, Button, Table, Modal } from '../../components/ui';
import { dataService } from '../../services/dataService';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

export function SupervisorDashboard() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [tasks, setTasks] = useState(() => dataService.getTasks());
  const [complaints, setComplaints] = useState(() => dataService.getComplaints());
  const [reviewTask, setReviewTask] = useState(null);
  const [rejectReason, setRejectReason] = useState('');

  const contractors = dataService.getUsers().filter((u) => u.role === 'Contractor');
  const overdueTasks = tasks.filter((t) => t.status === 'pending' && t.priority === 'high');
  const completedForReview = tasks.filter((t) => t.status === 'completed');

  const handleAllocate = (taskId, contractorId) => {
    setTasks([...dataService.allocateTaskToContractor(taskId, contractorId, user)]);
    showToast('Task allocated to contractor', 'success');
  };

  const handleApprove = (task) => {
    setTasks([...dataService.reviewTask(task.id, true, '', user)]);
    setReviewTask(null);
    showToast('Task approved & verified', 'success');
  };

  const handleReject = (e) => {
    e.preventDefault();
    if (!reviewTask || !rejectReason.trim()) return;
    const updated = dataService.reviewTask(reviewTask.id, false, rejectReason, user);
    setTasks([...updated]);
    const target = updated.find((t) => t.id === reviewTask.id);
    setReviewTask(null);
    setRejectReason('');
    showToast(
      target?.escalatedToAdmin
        ? 'Task rejected twice — ESCALATED TO ADMIN!'
        : 'Task rejected & returned for re-cleaning',
      target?.escalatedToAdmin ? 'danger' : 'warning'
    );
  };

  const handleResolveComplaint = (id) => {
    setComplaints([...dataService.updateComplaintStatus(id, 'resolved', user)]);
    showToast('Complaint marked resolved', 'success');
  };

  return (
    <AppShell title="Supervisor Operations">
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard label="Pending Verification" value={completedForReview.length} icon={CheckCircle2} tone="emerald" />
          <StatCard label="Overdue / Urgent" value={overdueTasks.length} icon={ClipboardList} tone="warning" />
          <StatCard label="Open Complaints" value={complaints.filter((c) => c.status === 'open').length} icon={AlertCircle} tone="danger" />
        </div>

        {/* Verify Before/After Photos */}
        <Card className="space-y-4">
          <h2 className="text-base font-semibold">Tasks Ready for Photo Verification</h2>
          <Table
            data={completedForReview}
            emptyTitle="No tasks awaiting verification"
            columns={[
              { key: 'title', label: 'Task' },
              { key: 'block', label: 'Block' },
              { key: 'status', label: 'Status', render: (r) => <Badge tone="emerald">{r.status}</Badge> },
              {
                key: 'actions',
                label: 'Verify',
                render: (r) => (
                  <Button size="sm" onClick={() => setReviewTask(r)}>
                    Review Photos
                  </Button>
                ),
              },
            ]}
          />
        </Card>

        {/* Allocate Tasks to Contractors */}
        <Card className="space-y-4">
          <h2 className="text-base font-semibold">Allocate Tasks &amp; Overdue Queue</h2>
          <Table
            data={tasks.slice(0, 10)}
            columns={[
              { key: 'title', label: 'Task' },
              { key: 'block', label: 'Block' },
              {
                key: 'priority',
                label: 'Priority',
                render: (r) => <Badge tone={r.priority === 'high' ? 'danger' : 'neutral'}>{r.priority}</Badge>,
              },
              {
                key: 'contractor',
                label: 'Allocate Contractor',
                render: (r) => (
                  <select
                    value={r.contractorId || ''}
                    onChange={(e) => handleAllocate(r.id, e.target.value)}
                    className="min-h-[38px] px-2.5 rounded-xl border border-slate-300 text-xs bg-white"
                  >
                    <option value="">Select contractor</option>
                    {contractors.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                ),
              },
            ]}
          />
        </Card>

        {/* Handle Complaints */}
        <Card className="space-y-4">
          <h2 className="text-base font-semibold">Open Complaints</h2>
          <Table
            data={complaints.filter((c) => c.status === 'open').slice(0, 6)}
            emptyTitle="No open complaints"
            columns={[
              { key: 'title', label: 'Issue' },
              { key: 'block', label: 'Block' },
              {
                key: 'actions',
                label: 'Action',
                render: (r) => (
                  <Button size="sm" variant="secondary" onClick={() => handleResolveComplaint(r.id)}>
                    Mark Resolved
                  </Button>
                ),
              },
            ]}
          />
        </Card>
      </div>

      {/* Photo Verification Modal */}
      <Modal open={Boolean(reviewTask)} onClose={() => setReviewTask(null)} title={reviewTask ? `Verify: ${reviewTask.title}` : ''}>
        {reviewTask && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="p-2 rounded-xl border border-slate-200 text-center">
                <p className="text-xs font-medium text-slate-500 mb-1">Before Photo</p>
                {reviewTask.beforePhoto ? (
                  <img src={reviewTask.beforePhoto} alt="Before" className="w-full h-32 object-cover rounded-lg" />
                ) : (
                  <div className="h-32 bg-slate-100 rounded-lg flex items-center justify-center text-xs text-slate-400">No photo</div>
                )}
              </div>
              <div className="p-2 rounded-xl border border-slate-200 text-center">
                <p className="text-xs font-medium text-slate-500 mb-1">After Photo</p>
                {reviewTask.afterPhoto ? (
                  <img src={reviewTask.afterPhoto} alt="After" className="w-full h-32 object-cover rounded-lg" />
                ) : (
                  <div className="h-32 bg-slate-100 rounded-lg flex items-center justify-center text-xs text-slate-400">No photo</div>
                )}
              </div>
            </div>

            <div className="flex gap-2">
              <Button className="flex-1" onClick={() => handleApprove(reviewTask)}>
                <CheckCircle2 className="w-4 h-4" /> Approve
              </Button>
            </div>

            <form onSubmit={handleReject} className="pt-3 border-t border-slate-100 space-y-2">
              <label className="block text-xs font-semibold text-slate-600">Or Reject with Reason</label>
              <input
                type="text"
                required
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="e.g. Basin still has stains"
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm"
              />
              <Button type="submit" variant="danger" className="w-full">
                <XCircle className="w-4 h-4" /> Reject &amp; Return
              </Button>
            </form>
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
