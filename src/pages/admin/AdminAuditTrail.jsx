import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { Badge, Table, ErrorState } from '../../components/ui';
import { apiClient } from '../../services/apiClient';

export function AdminAuditTrail() {
  const [query, setQuery] = useState('');
  const auditQ = useQuery({
    queryKey: ['audit', query],
    queryFn: () => apiClient.get(`/audit?limit=100&search=${encodeURIComponent(query)}`).then((r) => r.data.items),
  });

  if (auditQ.isError) return <AppShell title="Audit Trail"><ErrorState onRetry={auditQ.refetch} /></AppShell>;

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
          loading={auditQ.isLoading}
          data={auditQ.data || []}
          columns={[
            { key: 'actor', label: 'Actor' },
            { key: 'role', label: 'Role', render: (r) => <Badge tone="emerald">{r.role}</Badge> },
            { key: 'action', label: 'Action' },
            { key: 'target', label: 'Target' },
            { key: 'createdAt', label: 'Time', render: (r) => new Date(r.createdAt).toLocaleString() },
          ]}
        />
      </div>
    </AppShell>
  );
}
