import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { SlidersHorizontal, Clock } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { Button, Badge, Table, Drawer, Modal, Stepper, ErrorState } from '../../components/ui';
import { ComplaintPhotos } from '../../components/shared/ComplaintPhotos';
import { apiClient } from '../../services/apiClient';
import { useToast } from '../../context/ToastContext';

const STATUS_STEPS = ['open', 'assigned', 'in_progress', 'resolved', 'verified'];

export function AdminComplaints() {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [blockFilter, setBlockFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [selected, setSelected] = useState(null);
  const [slaOpen, setSlaOpen] = useState(false);
  const [sla, setSla] = useState({ highMinutes: 30, normalMinutes: 120, lowMinutes: 240 });

  const cmpQ = useQuery({
    queryKey: ['admin-complaints', blockFilter, statusFilter],
    queryFn: () => apiClient.get(`/complaints?limit=100&block=${blockFilter}&status=${statusFilter}`).then((r) => r.data.items),
    refetchInterval: 10000,
  });

  const handleStatusChange = async (id, nextStatus) => {
    const res = await apiClient.patch(`/complaints/${id}/status`, { status: nextStatus });
    setSelected(res.data);
    qc.invalidateQueries({ queryKey: ['admin-complaints'] });
    showToast(`Complaint marked as ${nextStatus}`, 'success');
  };

  const handleSaveSla = async (e) => {
    e.preventDefault();
    await apiClient.put('/settings', { escalationLimits: sla });
    setSlaOpen(false);
    showToast('Escalation time limits updated', 'success');
  };

  if (cmpQ.isError) return <AppShell title="Complaints & Escalation"><ErrorState onRetry={cmpQ.refetch} /></AppShell>;

  return (
    <AppShell title="Complaints & Escalation">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-slate-500" />
            <select value={blockFilter} onChange={(e) => setBlockFilter(e.target.value)} className="min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm bg-white">
              <option value="All">All Blocks</option><option value="Block A">Block A</option><option value="Block B">Block B</option><option value="Block C">Block C</option>
            </select>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm bg-white">
              <option value="All">All Statuses</option>
              {STATUS_STEPS.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <Button variant="secondary" onClick={() => setSlaOpen(true)}><Clock className="w-4 h-4" /> Escalation Limits</Button>
        </div>

        <Table
          loading={cmpQ.isLoading}
          data={cmpQ.data || []}
          columns={[
            { key: 'title', label: 'Issue' },
            { key: 'block', label: 'Block' },
            { key: 'priority', label: 'Priority', render: (r) => <Badge tone={r.priority === 'high' ? 'danger' : 'neutral'}>{r.priority}</Badge> },
            { key: 'status', label: 'Status', render: (r) => <Badge tone={r.status === 'open' ? 'danger' : r.status === 'resolved' || r.status === 'verified' ? 'success' : 'warning'}>{r.status}</Badge> },
            { key: 'actions', label: 'Details', render: (r) => <Button size="sm" variant="secondary" onClick={() => setSelected(r)}>View</Button> },
          ]}
        />
      </div>

      <Drawer open={Boolean(selected)} onClose={() => setSelected(null)} title={selected ? `Complaint Details` : ''}>
        {selected && (
          <div className="space-y-6">
            <div>
              <h3 className="text-base font-semibold">{selected.title}</h3>
              <p className="text-xs text-slate-500 mt-1">{selected.block} • {selected.category} • Reported by {selected.reportedBy}</p>
            </div>
            <Stepper steps={['Open', 'Assigned', 'In Progress', 'Resolved', 'Verified']} currentStep={Math.max(0, STATUS_STEPS.indexOf(selected.status))} />
            <ComplaintPhotos beforePhotoUrl={selected.beforePhotoUrl} afterPhotoUrl={selected.afterPhotoUrl} status={selected.status} />
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase text-slate-500">Update Status</p>
              <div className="flex flex-wrap gap-2">
                {STATUS_STEPS.map((s) => (
                  <Button key={s} size="sm" variant={selected.status === s ? 'primary' : 'secondary'} onClick={() => handleStatusChange(selected._id, s)}>{s}</Button>
                ))}
              </div>
            </div>
          </div>
        )}
      </Drawer>

      <Modal open={slaOpen} onClose={() => setSlaOpen(false)} title="Escalation Time Limits (Minutes)">
        <form onSubmit={handleSaveSla} className="space-y-4">
          <div><label className="block text-sm font-medium mb-1">High Priority SLA (mins)</label><input type="number" min={5} value={sla.highMinutes} onChange={(e) => setSla({ ...sla, highMinutes: Number(e.target.value) })} className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm" /></div>
          <div><label className="block text-sm font-medium mb-1">Normal Priority SLA (mins)</label><input type="number" min={15} value={sla.normalMinutes} onChange={(e) => setSla({ ...sla, normalMinutes: Number(e.target.value) })} className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm" /></div>
          <div><label className="block text-sm font-medium mb-1">Low Priority SLA (mins)</label><input type="number" min={30} value={sla.lowMinutes} onChange={(e) => setSla({ ...sla, lowMinutes: Number(e.target.value) })} className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm" /></div>
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setSlaOpen(false)}>Cancel</Button><Button type="submit">Save Limits</Button></div>
        </form>
      </Modal>
    </AppShell>
  );
}
