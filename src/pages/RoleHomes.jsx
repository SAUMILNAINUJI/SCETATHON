import React from 'react';
import { AppShell } from '../components/layout/AppShell';
import { StatCard, Card, Badge, Table } from '../components/ui';
import { dataService } from '../services/dataService';
import { ClipboardList, AlertCircle, MapPin, CheckCircle2 } from 'lucide-react';

const STATUS_TONE = {
  green: 'success',
  yellow: 'warning',
  red: 'danger',
  open: 'danger',
  assigned: 'warning',
  in_progress: 'emerald',
  resolved: 'success',
  verified: 'success',
  pending: 'warning',
  completed: 'success',
};

export function AdminHome() {
  const zones = dataService.getZones();
  const complaints = dataService.getComplaints();
  const tasks = dataService.getTasks();
  const openCount = complaints.filter((c) => c.status === 'open').length;

  return (
    <AppShell title="Admin Dashboard">
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="Total Zones" value={zones.length} subtext="Blocks A, B, C" icon={MapPin} tone="emerald" />
          <StatCard label="Active Tasks" value={tasks.length} subtext="Across 12 workers" icon={ClipboardList} tone="success" />
          <StatCard label="Open Complaints" value={openCount} subtext={`${complaints.length} total`} icon={AlertCircle} tone="danger" />
          <StatCard label="Campus Score" value="70%" subtext="Block A 92% • B 71% • C 46%" icon={CheckCircle2} tone="warning" />
        </div>

        <Card>
          <h2 className="text-base font-semibold mb-4">Zone Health Overview</h2>
          <Table
            data={zones}
            columns={[
              { key: 'name', label: 'Zone' },
              { key: 'block', label: 'Block' },
              { key: 'type', label: 'Type' },
              { key: 'score', label: 'Score', render: (r) => `${r.score}%` },
              {
                key: 'status',
                label: 'Status',
                render: (r) => <Badge tone={STATUS_TONE[r.status]}>{r.status.toUpperCase()}</Badge>,
              },
            ]}
          />
        </Card>
      </div>
    </AppShell>
  );
}

export function SupervisorHome() {
  const complaints = dataService.getComplaints();
  const tasks = dataService.getTasks();

  return (
    <AppShell title="Supervisor Dashboard">
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard label="Pending Triage" value={complaints.filter((c) => c.status === 'open').length} icon={AlertCircle} tone="danger" />
          <StatCard label="In Progress" value={tasks.filter((t) => t.status === 'in_progress').length} icon={ClipboardList} tone="warning" />
          <StatCard label="Verified Today" value={tasks.filter((t) => t.status === 'verified').length} icon={CheckCircle2} tone="success" />
        </div>
        <Card>
          <h2 className="text-base font-semibold mb-4">Recent Complaints</h2>
          <Table
            data={complaints.slice(0, 8)}
            columns={[
              { key: 'id', label: 'ID' },
              { key: 'title', label: 'Issue' },
              { key: 'block', label: 'Block' },
              { key: 'status', label: 'Status', render: (r) => <Badge tone={STATUS_TONE[r.status]}>{r.status}</Badge> },
            ]}
          />
        </Card>
      </div>
    </AppShell>
  );
}

export function ContractorHome() {
  const tasks = dataService.getTasks();
  const workers = dataService.getUsers().filter((u) => u.role === 'Worker');

  return (
    <AppShell title="Contractor Dashboard">
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard label="Deployed Workers" value={workers.length} icon={CheckCircle2} tone="emerald" />
          <StatCard label="Assigned Work Orders" value={tasks.length} icon={ClipboardList} tone="warning" />
          <StatCard label="Completed / Verified" value={tasks.filter((t) => t.status === 'completed' || t.status === 'verified').length} icon={CheckCircle2} tone="success" />
        </div>
        <Card>
          <h2 className="text-base font-semibold mb-4">Work Orders</h2>
          <Table
            data={tasks.slice(0, 8)}
            columns={[
              { key: 'id', label: 'ID' },
              { key: 'title', label: 'Task' },
              { key: 'block', label: 'Block' },
              { key: 'status', label: 'Status', render: (r) => <Badge tone={STATUS_TONE[r.status]}>{r.status}</Badge> },
            ]}
          />
        </Card>
      </div>
    </AppShell>
  );
}

export function WorkerHome() {
  const tasks = dataService.getTasks().slice(0, 6);

  return (
    <AppShell title="My Daily Tasks">
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <StatCard label="Today's Tasks" value={tasks.length} icon={ClipboardList} tone="emerald" />
          <StatCard label="Pending" value={tasks.filter((t) => t.status === 'pending').length} icon={AlertCircle} tone="warning" />
        </div>
        <Card>
          <h2 className="text-base font-semibold mb-4">Assigned Checklist</h2>
          <Table
            data={tasks}
            columns={[
              { key: 'title', label: 'Task' },
              { key: 'block', label: 'Block' },
              { key: 'dueTime', label: 'Due' },
              { key: 'status', label: 'Status', render: (r) => <Badge tone={STATUS_TONE[r.status]}>{r.status}</Badge> },
            ]}
          />
        </Card>
      </div>
    </AppShell>
  );
}

export function CampusHome() {
  const zones = dataService.getZones();
  const complaints = dataService.getComplaints().slice(0, 5);

  return (
    <AppShell title="Campus Sanitation">
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard label="Campus Zones" value={zones.length} icon={MapPin} tone="emerald" />
          <StatCard label="Green Zones" value={zones.filter((z) => z.status === 'green').length} icon={CheckCircle2} tone="success" />
          <StatCard label="Needs Attention" value={zones.filter((z) => z.status === 'red').length} icon={AlertCircle} tone="danger" />
        </div>
        <Card>
          <h2 className="text-base font-semibold mb-4">Recent Campus Reports</h2>
          <Table
            data={complaints}
            columns={[
              { key: 'title', label: 'Issue' },
              { key: 'block', label: 'Block' },
              { key: 'status', label: 'Status', render: (r) => <Badge tone={STATUS_TONE[r.status]}>{r.status}</Badge> },
            ]}
          />
        </Card>
      </div>
    </AppShell>
  );
}
