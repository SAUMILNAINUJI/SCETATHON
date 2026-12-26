import React, { useState, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { QRCodeCanvas } from 'qrcode.react';
import { Plus, QrCode, Trash2, Edit2, Download, Printer } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { Button, Badge, Table, Modal, ErrorState } from '../../components/ui';
import { apiClient } from '../../services/apiClient';
import { useToast } from '../../context/ToastContext';

export function AdminResources() {
  const { showToast, confirm } = useToast();
  const qc = useQueryClient();
  const [newType, setNewType] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [qrZone, setQrZone] = useState(null);
  const [editing, setEditing] = useState({ _id: '', name: '', block: 'Block A', floor: 'Ground Floor', type: 'Toilet' });
  const qrRef = useRef(null);

  const resQ = useQuery({ queryKey: ['resources'], queryFn: () => apiClient.get('/resources?limit=100').then((r) => r.data.items) });
  const setQ = useQuery({ queryKey: ['settings'], queryFn: () => apiClient.get('/settings').then((r) => r.data) });

  const zones = resQ.data || [];
  const types = setQ.data?.resourceTypes || ['Toilet', 'Classroom', 'Lab'];

  const handleAddType = async (e) => {
    e.preventDefault();
    if (!newType.trim()) return;
    const next = [...new Set([...types, newType.trim()])];
    await apiClient.put('/settings', { resourceTypes: next });
    setNewType('');
    qc.invalidateQueries({ queryKey: ['settings'] });
    showToast('Custom resource type added', 'success');
  };

  const handleSaveZone = async (e) => {
    e.preventDefault();
    if (!editing.name.trim()) return;
    if (editing._id) {
      await apiClient.put(`/resources/${editing._id}`, editing);
    } else {
      await apiClient.post('/resources', editing);
    }
    setFormOpen(false);
    qc.invalidateQueries({ queryKey: ['resources'] });
    showToast(editing._id ? 'Resource updated' : 'Resource added', 'success');
  };

  const handleDelete = async (z) => {
    const ok = await confirm({ title: 'Delete Resource', message: `Remove ${z.name} from ${z.block}?`, confirmText: 'Delete', tone: 'danger' });
    if (!ok) return;
    await apiClient.delete(`/resources/${z._id}`);
    qc.invalidateQueries({ queryKey: ['resources'] });
    showToast('Resource deleted', 'success');
  };

  const handleDownloadQR = () => {
    const canvas = qrRef.current?.querySelector('canvas');
    if (!canvas) return;
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `${qrZone.code || qrZone._id}-qr.png`;
    a.click();
  };

  if (resQ.isError) return <AppShell title="Campus Resources & QR"><ErrorState onRetry={resQ.refetch} /></AppShell>;

  return (
    <AppShell title="Campus Resources & QR">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <form onSubmit={handleAddType} className="flex items-center gap-2">
            <input
              type="text"
              value={newType}
              onChange={(e) => setNewType(e.target.value)}
              placeholder="New resource type (e.g. Canteen)"
              className="min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm bg-white"
            />
            <Button type="submit" variant="secondary">Add Type</Button>
          </form>

          <Button onClick={() => { setEditing({ _id: '', name: '', block: 'Block A', floor: 'Ground Floor', type: types[0] || 'Toilet' }); setFormOpen(true); }}>
            <Plus className="w-4 h-4" /> Add Resource
          </Button>
        </div>

        <Table
          loading={resQ.isLoading}
          data={zones}
          columns={[
            { key: 'name', label: 'Resource Name' },
            { key: 'block', label: 'Block' },
            { key: 'floor', label: 'Floor' },
            { key: 'type', label: 'Type', render: (r) => <Badge tone="emerald">{r.type}</Badge> },
            {
              key: 'actions',
              label: 'Actions',
              render: (r) => (
                <div className="flex items-center gap-1">
                  <Button size="sm" variant="secondary" onClick={() => setQrZone(r)}><QrCode className="w-4 h-4" /> QR</Button>
                  <Button size="sm" variant="ghost" onClick={() => { setEditing(r); setFormOpen(true); }}><Edit2 className="w-4 h-4" /></Button>
                  <Button size="sm" variant="ghost" onClick={() => handleDelete(r)}><Trash2 className="w-4 h-4 text-[#E11D48]" /></Button>
                </div>
              ),
            },
          ]}
        />
      </div>

      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editing._id ? 'Edit Resource' : 'Add Resource'}>
        <form onSubmit={handleSaveZone} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Resource Name</label>
            <input type="text" required value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">Block</label>
              <select value={editing.block} onChange={(e) => setEditing({ ...editing, block: e.target.value })} className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm bg-white">
                <option>Block A</option><option>Block B</option><option>Block C</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Floor</label>
              <select value={editing.floor} onChange={(e) => setEditing({ ...editing, floor: e.target.value })} className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm bg-white">
                <option>Ground Floor</option><option>1st Floor</option><option>2nd Floor</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Resource Type</label>
            <select value={editing.type} onChange={(e) => setEditing({ ...editing, type: e.target.value })} className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm bg-white">
              {types.map((t) => <option key={t}>{t}</option>)}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button type="submit">Save Resource</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(qrZone)} onClose={() => setQrZone(null)} title={qrZone ? `QR Code — ${qrZone.name}` : ''}>
        {qrZone && (
          <div className="flex flex-col items-center gap-4 text-center">
            <div ref={qrRef} className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
              <QRCodeCanvas value={`${window.location.origin}/s/${qrZone.qrCode || qrZone.code || qrZone._id}`} size={200} />
            </div>
            <p className="text-xs text-slate-500">Link: {window.location.origin}/s/{qrZone.qrCode || qrZone.code || qrZone._id}</p>
            <div className="flex gap-3">
              <Button variant="secondary" onClick={handleDownloadQR}><Download className="w-4 h-4" /> Download PNG</Button>
              <Button onClick={() => window.print()}><Printer className="w-4 h-4" /> Print</Button>
            </div>
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
