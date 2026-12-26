import React, { useState } from 'react';
import { CalendarPlus, Plus } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { Button, Badge, Table, Modal } from '../../components/ui';
import { dataService } from '../../services/dataService';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

export function AdminSchedules() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const zones = dataService.getZones();
  const [schedules, setSchedules] = useState(() => dataService.getSchedules());
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    zoneId: zones[0]?.id || '',
    frequency: 'Twice Daily',
    checklistText: 'Mop floor, Sanitize basins, Refill soap',
  });

  const handleSave = (e) => {
    e.preventDefault();
    const checklist = form.checklistText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    setSchedules([...dataService.saveSchedule({ zoneId: form.zoneId, frequency: form.frequency, checklist }, user)]);
    setModalOpen(false);
    showToast('Schedule saved', 'success');
  };

  const handleGenerate = () => {
    const count = dataService.generateTodaysTasks(user);
    showToast(`Generated ${count} tasks for today`, 'success');
  };

  return (
    <AppShell title="Cleaning Schedules">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-600">Configure cleaning frequency and checklists per resource.</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setModalOpen(true)}>
              <Plus className="w-4 h-4" /> Set Schedule
            </Button>
            <Button onClick={handleGenerate}>
              <CalendarPlus className="w-4 h-4" /> Generate Today&apos;s Tasks
            </Button>
          </div>
        </div>

        <Table
          data={schedules}
          columns={[
            {
              key: 'zoneId',
              label: 'Resource',
              render: (r) => zones.find((z) => z.id === r.zoneId)?.name || r.zoneId,
            },
            { key: 'frequency', label: 'Frequency', render: (r) => <Badge tone="emerald">{r.frequency}</Badge> },
            {
              key: 'checklist',
              label: 'Checklist Items',
              render: (r) => (r.checklist || []).join(' • '),
            },
          ]}
        />
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Set Resource Schedule">
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Resource</label>
            <select
              value={form.zoneId}
              onChange={(e) => setForm({ ...form, zoneId: e.target.value })}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
            >
              {zones.map((z) => (
                <option key={z.id} value={z.id}>{z.name} ({z.block})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Frequency</label>
            <select
              value={form.frequency}
              onChange={(e) => setForm({ ...form, frequency: e.target.value })}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
            >
              <option>Twice Daily</option>
              <option>Every 4 Hours</option>
              <option>Daily</option>
              <option>Weekly</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Checklist (comma-separated)</label>
            <textarea
              rows={3}
              value={form.checklistText}
              onChange={(e) => setForm({ ...form, checklistText: e.target.value })}
              className="w-full p-3 rounded-xl border border-slate-300 text-sm"
            />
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
