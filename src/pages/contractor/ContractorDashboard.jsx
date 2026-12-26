import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Users, ClipboardList, Award, RotateCcw } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { StatCard, Card, Badge, Button, Table, Modal, ErrorState } from '../../components/ui';
import { apiClient } from '../../services/apiClient';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

export function ContractorDashboard() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [recleanTask, setRecleanTask] = useState(null);
  const [reason, setReason] = useState('');

  const tasksQ = useQuery({ queryKey: ['con-tasks'], queryFn: () => apiClient.get('/tasks?limit=100').then((r) => r.data.items), refetchInterval: 10000 });
  const wrkQ = useQuery({ queryKey: ['con-workers'], queryFn: () => apiClient.get('/users').then((r) => r.data.items) });
  const repQ = useQuery({ queryKey: ['con-reports'], queryFn: () => apiClient.get('/reports').then((r) => r.data.contractorScores || []) });

  if (tasksQ.isError) return <AppShell title="Contractor Portal"><ErrorState onRetry={tasksQ.refetch} /></AppShell>;

  const tasks = tasksQ.data || [];
  const workers = wrkQ.data || [];
  const myScore = (repQ.data || []).find((s) => s.name === user?.name) || (repQ.data || [])[0];

  const handleAssignWorker = async (taskId, workerId) => {
    await apiClient.patch(`/tasks/${taskId}/assign`, { workerId });
    qc.invalidateQueries({ queryKey: ['con-tasks'] });
    showToast('Worker assigned', 'success');
  };

  const handleRequestReclean = async (e) => {
    e.preventDefault();
    if (!recleanTask || !reason.trim()) return;
    await apiClient.patch(`/tasks/${recleanTask._id}/review`, { approved: false, reason });
    setRecleanTask(null);
    setReason('');
    qc.invalidateQueries({ queryKey: ['con-tasks'] });
    showToast('Re-cleaning requested', 'warning');
  };

  return (
    <AppShell title="Contractor Portal">
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard label="Active Workers" value={workers.length} icon={Users} tone="emerald" />
          <StatCard label="Work Orders" value={tasks.length} icon={ClipboardList} tone="warning" />
          <StatCard label="Performance Score" value={`${myScore?.performance ?? 0}%`} subtext="50% on-time • 30% approval • 20% rating" icon={Award} tone="success" />
        </div>

        <Card className="space-y-4">
          <h2 className="text-base font-semibold">Assign / Change Workers &amp; Review</h2>
          <Table
            loading={tasksQ.isLoading}
            data={tasks}
            columns={[
              { key: 'title', label: 'Task' },
              { key: 'block', label: 'Block' },
              { key: 'status', label: 'Status', render: (r) => <Badge tone={r.status === 'verified' || r.status === 'completed' ? 'success' : r.status === 'rejected' ? 'danger' : 'warning'}>{r.status}</Badge> },
              {
                key: 'worker',
                label: 'Assigned Worker',
                render: (r) => (
                  <select value={r.assignedTo || ''} onChange={(e) => handleAssignWorker(r._id, e.target.value)} className="min-h-[38px] px-2.5 rounded-xl border border-slate-300 text-xs bg-white">
                    <option value="">Unassigned</option>
                    {workers.map((w) => <option key={w._id} value={w._id}>{w.name}</option>)}
                  </select>
                ),
              },
              {
                key: 'actions',
                label: 'Review',
                render: (r) => <Button size="sm" variant="secondary" onClick={() => setRecleanTask(r)}><RotateCcw className="w-3.5 h-3.5" /> Re-clean</Button>,
              },
            ]}
          />
        </Card>
      </div>

      <Modal open={Boolean(recleanTask)} onClose={() => setRecleanTask(null)} title="Request Re-cleaning">
        <form onSubmit={handleRequestReclean} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Reason</label>
            <textarea required rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Specify what needs re-cleaning..." className="w-full p-3 rounded-xl border border-slate-300 text-sm" />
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
