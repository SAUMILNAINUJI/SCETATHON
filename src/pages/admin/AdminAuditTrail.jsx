import React, { useState } from 'react';
import { Search } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { Badge, Table } from '../../components/ui';
import { dataService } from '../../services/dataService';

export function AdminAuditTrail() {
  const [query, setQuery] = useState('');
  const logs = dataService.getAuditLog();

  const filtered = logs.filter((l) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      l.actor.toLowerCase().includes(q) ||
      l.role.toLowerCase().includes(q) ||
      l.action.toLowerCase().includes(q) ||
      l.target.toLowerCase().includes(q)
    );
  });

  return (
    <AppShell title="Audit Trail">
      <div className="space-y-6">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search actor, action, or target..."
            className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-slate-300 bg-white text-sm"
          />
        </div>

        <Table
          data={filtered}
          columns={[
            { key: 'actor', label: 'Actor' },
            { key: 'role', label: 'Role', render: (r) => <Badge tone="emerald">{r.role}</Badge> },
            { key: 'action', label: 'Action' },
            { key: 'target', label: 'Target' },
            {
              key: 'timestamp',
              label: 'Time',
              render: (r) => new Date(r.timestamp).toLocaleString(),
            },
          ]}
        />
      </div>
    </AppShell>
  );
}
