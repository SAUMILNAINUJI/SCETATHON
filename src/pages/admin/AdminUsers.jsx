import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Upload, Plus, Trash2, Download } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { Button, Badge, Table, Modal, Card, ErrorState } from '../../components/ui';
import { apiClient } from '../../services/apiClient';
import { useToast } from '../../context/ToastContext';

export function AdminUsers() {
  const { showToast, confirm } = useToast();
  const qc = useQueryClient();
  const [roleFilter, setRoleFilter] = useState('All');
  const [addOpen, setAddOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [previewRows, setPreviewRows] = useState([]);
  const [importResult, setImportResult] = useState(null);
  const [newUser, setNewUser] = useState({ name: '', email: '', role: 'Worker', block: 'Block A' });

  const usersQ = useQuery({
    queryKey: ['users', roleFilter],
    queryFn: () => apiClient.get(`/users?limit=100&role=${roleFilter}`).then((r) => r.data.items),
  });

  const handleAddUser = async (e) => {
    e.preventDefault();
    const res = await apiClient.post('/users', newUser);
    setAddOpen(false);
    setNewUser({ name: '', email: '', role: 'Worker', block: 'Block A' });
    qc.invalidateQueries({ queryKey: ['users'] });
    showToast(`User added. Temp password: ${res.data.tempPassword}`, 'success');
  };

  const handleDelete = async (u) => {
    const ok = await confirm({ title: 'Remove User', message: `Remove ${u.name} (${u.role})?`, confirmText: 'Remove', tone: 'danger' });
    if (!ok) return;
    await apiClient.delete(`/users/${u._id}`);
    qc.invalidateQueries({ queryKey: ['users'] });
    showToast('User removed', 'success');
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (!Array.isArray(parsed)) throw new Error('JSON must be an array');
        setPreviewRows(parsed);
        setImportResult(null);
      } catch {
        showToast('Invalid JSON file format', 'danger');
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmImport = async () => {
    const res = await apiClient.post('/users/import', previewRows);
    setImportResult(res.data);
    qc.invalidateQueries({ queryKey: ['users'] });
    showToast(`Imported: ${res.data.added} added, ${res.data.updated} updated, ${res.data.failed.length} failed`, 'success');
  };

  if (usersQ.isError) return <AppShell title="Users & Staff Import"><ErrorState onRetry={usersQ.refetch} /></AppShell>;

  return (
    <AppShell title="Users & Staff Import">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {['All', 'Supervisor', 'Contractor', 'Worker'].map((r) => (
              <Button key={r} size="sm" variant={roleFilter === r ? 'primary' : 'secondary'} onClick={() => setRoleFilter(r)}>{r}</Button>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => { setImportOpen(true); setPreviewRows([]); setImportResult(null); }}>
              <Upload className="w-4 h-4" /> Import JSON
            </Button>
            <Button onClick={() => setAddOpen(true)}><Plus className="w-4 h-4" /> Add User</Button>
          </div>
        </div>

        <Table
          loading={usersQ.isLoading}
          data={usersQ.data || []}
          columns={[
            { key: 'name', label: 'Name' },
            { key: 'email', label: 'Email' },
            { key: 'role', label: 'Role', render: (r) => <Badge tone="emerald">{r.role}</Badge> },
            { key: 'block', label: 'Block' },
            {
              key: 'actions',
              label: 'Actions',
              render: (r) => <Button size="sm" variant="ghost" onClick={() => handleDelete(r)}><Trash2 className="w-4 h-4 text-[#E11D48]" /></Button>,
            },
          ]}
        />
      </div>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add Staff / User">
        <form onSubmit={handleAddUser} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Full Name</label>
            <input type="text" required value={newUser.name} onChange={(e) => setNewUser({ ...newUser, name: e.target.value })} className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Email</label>
            <input type="email" required value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">Role</label>
              <select value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value })} className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm bg-white">
                <option>Supervisor</option><option>Contractor</option><option>Worker</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Block</label>
              <select value={newUser.block} onChange={(e) => setNewUser({ ...newUser, block: e.target.value })} className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm bg-white">
                <option>Block A</option><option>Block B</option><option>Block C</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button type="submit">Save User</Button>
          </div>
        </form>
      </Modal>

      <Modal open={importOpen} onClose={() => setImportOpen(false)} title="Import Users from JSON" maxWidth="max-w-2xl">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
            <span className="text-xs text-slate-600">Download 50-record sample (includes 1 invalid row).</span>
            <a href="/sample-staff.json" download="sample-staff.json">
              <Button size="sm" variant="secondary"><Download className="w-4 h-4" /> sample-staff.json</Button>
            </a>
          </div>
          <input type="file" accept=".json,application/json" onChange={handleFileUpload} className="block w-full text-sm text-slate-600 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-sm file:font-semibold file:bg-emerald-50 file:text-[#059669]" />
          {previewRows.length > 0 && !importResult && (
            <div className="space-y-3">
              <p className="text-sm font-medium">Preview: {previewRows.length} records</p>
              <Button onClick={handleConfirmImport} className="w-full">Validate &amp; Import Now</Button>
            </div>
          )}
          {importResult && (
            <Card className="space-y-3 bg-slate-50">
              <div className="flex flex-wrap gap-2">
                <Badge tone="success">Added: {importResult.added}</Badge>
                <Badge tone="emerald">Updated: {importResult.updated}</Badge>
                <Badge tone="danger">Failed: {importResult.failed.length}</Badge>
              </div>
              {importResult.failed.map((f, idx) => (
                <p key={idx} className="text-xs text-slate-700">Row {f.row} ({f.staffId} / {f.name}): {f.reasons}</p>
              ))}
            </Card>
          )}
        </div>
      </Modal>
    </AppShell>
  );
}
