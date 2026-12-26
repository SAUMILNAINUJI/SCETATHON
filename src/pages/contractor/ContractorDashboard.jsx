import React, { useState } from 'react';
import { Users, ClipboardList, Award, RotateCcw } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { StatCard, Card, Badge, Button, Table, Modal } from '../../components/ui';
import { dataService } from '../../services/dataService';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

export function ContractorDashboard() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [tasks, setTasks] = useState(() => dataService.getTasks());
  const [recleanTask, setRecleanTask] = useState(null);
  const [reason, setReason] = useState('');

  const workers = dataService.getUsers().filter((u) => u.role === 'Worker');
  const scores = dataService.getContractorScores();
  const myScore = scores.find((s) => s.email === user?.email) || scores[0];

  const handleAssignWorker = (taskId, workerId) => {
    setTasks([...dataService.assignTaskToWorker(taskId, workerId, user)]);
    showToast('Worker assigned', 'success');
  };

  const handleRequestReclean = (e) => {
    e.preventDefault();
    if (!recleanTask || !reason.trim()) return;
    setTasks([...dataService.reviewTask(recleanTask.id, false, reason, user)]);
    setRecleanTask(null);
    setReason('');
    showToast('Re-cleaning requested', 'warning');
  };

  return (
    <AppShell title="Contractor Portal">
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard label="Active Workers" value={workers.length} subtext="100% present today" icon={Users} tone="emerald" />
          <StatCard label="Work Orders" value={tasks.length} icon={ClipboardList} tone="warning" />
          <StatCard
            label="Performance Score"
            value={`${myScore?.performance || 85}%`}
            subtext="50% on-time • 30% approval • 20% rating"
            icon={Award}
            tone="success"
          />
        </div>

        {/* Assign or Change Workers */}
        <Card className="space-y-4">
          <h2 className="text-base font-semibold">Assign / Change Workers &amp; Review</h2>
          <Table
            data={tasks.slice(0, 12)}
            columns={[
              { key: 'title', label: 'Task' },
              { key: 'block', label: 'Block' },
              {
                key: 'status',
                label: 'Status',
                render: (r) => (
                  <Badge tone={r.status === 'verified' || r.status === 'completed' ? 'success' : r.status === 'rejected' ? 'danger' : 'warning'}>
                    {r.status}
                  </Badge>
                ),
              },
              {
                key: 'worker',
                label: 'Assigned Worker',
                render: (r) => (
                  <select
                    value={r.assignedTo || ''}
                    onChange={(e) => handleAssignWorker(r.id, e.target.value)}
                    className="min-h-[38px] px-2.5 rounded-xl border border-slate-300 text-xs bg-white"
                  >
                    <option value="">Unassigned</option>
                    {workers.map((w) => (
                      <option key={w.id} value={w.id}>{w.name}</option>
                    ))}
                  </select>
                ),
              },
              {
                key: 'actions',
                label: 'Review',
                render: (r) => (
                  <Button size="sm" variant="secondary" onClick={() => setRecleanTask(r)}>
                    <RotateCcw className="w-3.5 h-3.5" /> Re-clean
                  </Button>
                ),
              },
            ]}
          />
        </Card>
      </div>

      <Modal open={Boolean(recleanTask)} onClose={() => setRecleanTask(null)} title="Request Re-cleaning">
        <form onSubmit={handleRequestReclean} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Reason</label>
            <textarea
              required
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Specify what needs re-cleaning..."
              className="w-full p-3 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRecleanTask(null)}>Cancel</Button>
            <Button type="submit" variant="danger">Request Re-cleaning</Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
