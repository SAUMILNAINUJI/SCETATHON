import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarPlus, Plus } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { Button, Badge, Table, Modal, ErrorState } from '../../components/ui';
import { apiClient } from '../../services/apiClient';
import { useToast } from '../../context/ToastContext';

export function AdminSchedules() {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ resourceId: '', frequency: 'Twice Daily', checklistText: 'Mop floor, Sanitize basins, Refill soap' });

  const resQ = useQuery({ queryKey: ['resources'], queryFn: () => apiClient.get('/resources?limit=100').then((r) => r.data.items) });
  const schQ = useQuery({ queryKey: ['schedules'], queryFn: () => apiClient.get('/schedules?limit=100').then((r) => r.data.items) });

  const zones = resQ.data || [];
  const schedules = schQ.data || [];

  const handleSave = async (e) => {
    e.preventDefault();
    const checklist = form.checklistText.split(',').map((s) => s.trim()).filter(Boolean);
    await apiClient.post('/schedules', { resourceId: form.resourceId || zones[0]?._id, frequency: form.frequency, checklist });
    setModalOpen(false);
    qc.invalidateQueries({ queryKey: ['schedules'] });
    showToast('Schedule saved', 'success');
  };

  const handleGenerate = async () => {
    const res = await apiClient.post('/schedules/generate');
    showToast(`Generated ${res.data.created} tasks for today`, 'success');
  };

  if (schQ.isError) return <AppShell title="Cleaning Schedules"><ErrorState onRetry={schQ.refetch} /></AppShell>;

  return (
    <AppShell title="Cleaning Schedules">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-600">Configure cleaning frequency and checklists per resource.</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setModalOpen(true)}><Plus className="w-4 h-4" /> Set Schedule</Button>
            <Button onClick={handleGenerate}><CalendarPlus className="w-4 h-4" /> Generate Today&apos;s Tasks</Button>
          </div>
        </div>

        <Table
          loading={schQ.isLoading}
          data={schedules}
          columns={[
            { key: 'resourceId', label: 'Resource', render: (r) => zones.find((z) => z._id === r.resourceId)?.name || r.resourceId },
            { key: 'frequency', label: 'Frequency', render: (r) => <Badge tone="emerald">{r.frequency}</Badge> },
            { key: 'checklist', label: 'Checklist Items', render: (r) => (r.checklist || []).join(' • ') },
          ]}
        />
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Set Resource Schedule">
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Resource</label>
            <select value={form.resourceId || zones[0]?._id || ''} onChange={(e) => setForm({ ...form, resourceId: e.target.value })} className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm bg-white">
              {zones.map((z) => <option key={z._id} value={z._id}>{z.name} ({z.block})</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Frequency</label>
            <select value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value })} className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm bg-white">
              <option>Twice Daily</option><option>Every 4 Hours</option><option>Daily</option><option>Weekly</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Checklist (comma-separated)</label>
            <textarea rows={3} value={form.checklistText} onChange={(e) => setForm({ ...form, checklistText: e.target.value })} className="w-full p-3 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit">Save Schedule</Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
