import React, { useState } from 'react';
import { AppShell } from '../../components/layout/AppShell';
import { StatCard, Card, Badge, Table, Modal } from '../../components/ui';
import { dataService } from '../../services/dataService';
import { CheckCircle2, Clock, AlertCircle, Star } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';

const WEEKLY_DATA = [
  { day: 'Mon', completed: 22, overdue: 2 },
  { day: 'Tue', completed: 24, overdue: 1 },
  { day: 'Wed', completed: 19, overdue: 4 },
  { day: 'Thu', completed: 23, overdue: 2 },
  { day: 'Fri', completed: 25, overdue: 0 },
  { day: 'Sat', completed: 18, overdue: 3 },
];

const STATUS_COLOR = {
  green: { fill: '#DCFCE7', stroke: '#16A34A', text: '#16A34A', badge: 'success' },
  yellow: { fill: '#FEF3C7', stroke: '#D97706', text: '#D97706', badge: 'warning' },
  red: { fill: '#FEE2E2', stroke: '#DC2626', text: '#DC2626', badge: 'danger' },
};

export function AdminDashboard() {
  const [selectedBlock, setSelectedBlock] = useState(null);
  const tasks = dataService.getTasks();
  const complaints = dataService.getComplaints();
  const ratings = dataService.getRatings();
  const contractorScores = dataService.getContractorScores();

  const completedCount = tasks.filter((t) => t.status === 'completed' || t.status === 'verified').length;
  const overdueCount = tasks.filter((t) => t.status === 'pending' && t.priority === 'high').length;
  const openComplaints = complaints.filter((c) => c.status === 'open').length;

  const avgRating = ratings.length
    ? (
        ratings.reduce((sum, r) => sum + (r.rating === 'happy' ? 5 : r.rating === 'neutral' ? 3 : 1), 0) /
        ratings.length
      ).toFixed(1)
    : '4.0';

  const blockStats = ['Block A', 'Block B', 'Block C'].map((b) => dataService.getBlockStats(b));

  return (
    <AppShell title="Admin Dashboard">
      <div className="space-y-6">
        {/* KPI Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="Completed Tasks" value={completedCount} subtext={`of ${tasks.length} total`} icon={CheckCircle2} tone="success" />
          <StatCard label="Overdue / Urgent" value={overdueCount} subtext="High priority pending" icon={Clock} tone="warning" />
          <StatCard label="Open Complaints" value={openComplaints} subtext={`${complaints.length} total logged`} icon={AlertCircle} tone="danger" />
          <StatCard label="Average Rating" value={`${avgRating} / 5`} subtext={`${ratings.length} campus ratings`} icon={Star} tone="emerald" />
        </div>

        {/* Heatmap + Weekly Chart */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold">Campus SVG Heatmap</h2>
                <p className="text-xs text-slate-500">Click any block for score breakdown</p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-[#16A34A]" />80+</span>
                <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-[#D97706]" />50-79</span>
                <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-[#DC2626]" />&lt;50</span>
              </div>
            </div>

            <svg viewBox="0 0 600 220" className="w-full h-auto rounded-xl bg-slate-50 border border-slate-200 p-2">
              {blockStats.map((b, idx) => {
                const x = 20 + idx * 190;
                const c = STATUS_COLOR[b.status];
                return (
                  <g
                    key={b.block}
                    onClick={() => setSelectedBlock(b)}
                    className="cursor-pointer transition-opacity hover:opacity-85"
                  >
                    <rect
                      x={x}
                      y={25}
                      width={170}
                      height={170}
                      rx={16}
                      fill={c.fill}
                      stroke={c.stroke}
                      strokeWidth={2.5}
                    />
                    <text x={x + 85} y={75} textAnchor="middle" fill="#0F172A" fontSize="18" fontWeight="700">
                      {b.block}
                    </text>
                    <text x={x + 85} y={115} textAnchor="middle" fill={c.text} fontSize="30" fontWeight="700">
                      {b.score}%
                    </text>
                    <text x={x + 85} y={150} textAnchor="middle" fill="#475569" fontSize="12">
                      {b.openComplaints} open complaints
                    </text>
                  </g>
                );
              })}
            </svg>
          </Card>

          <Card className="space-y-4">
            <div>
              <h2 className="text-base font-semibold">Weekly Task Completion</h2>
              <p className="text-xs text-slate-500">Completed vs Overdue tasks</p>
            </div>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={WEEKLY_DATA}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="day" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="completed" fill="#047857" radius={[6, 6, 0, 0]} name="Completed" />
                  <Bar dataKey="overdue" fill="#DC2626" radius={[6, 6, 0, 0]} name="Overdue" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>

        {/* Contractor Scores + Recent Complaints */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="space-y-4">
            <div>
              <h2 className="text-base font-semibold">Contractor Performance</h2>
              <p className="text-xs text-slate-500">50% on-time + 30% first-time approval + 20% rating</p>
            </div>
            <div className="space-y-3">
              {contractorScores.map((c) => (
                <div key={c.id} className="p-3.5 rounded-2xl border border-slate-200 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#0F172A]">{c.name}</p>
                    <p className="text-xs text-slate-500">{c.block} • On-time {c.onTime}% • Approval {c.firstTimeApproval}%</p>
                  </div>
                  <Badge tone={c.performance >= 80 ? 'success' : c.performance >= 50 ? 'warning' : 'danger'}>
                    {c.performance}%
                  </Badge>
                </div>
              ))}
            </div>
          </Card>

          <Card className="space-y-4">
            <h2 className="text-base font-semibold">Recent Complaints</h2>
            <Table
              data={complaints.slice(0, 5)}
              columns={[
                { key: 'title', label: 'Issue' },
                { key: 'block', label: 'Block' },
                {
                  key: 'status',
                  label: 'Status',
                  render: (r) => (
                    <Badge tone={r.status === 'open' ? 'danger' : r.status === 'resolved' || r.status === 'verified' ? 'success' : 'warning'}>
                      {r.status}
                    </Badge>
                  ),
                },
              ]}
            />
          </Card>
        </div>
      </div>

      {/* Block Detail Modal */}
      <Modal
        open={Boolean(selectedBlock)}
        onClose={() => setSelectedBlock(null)}
        title={selectedBlock ? `${selectedBlock.block} Score Breakdown` : ''}
      >
        {selectedBlock && (
          <div className="space-y-3 text-sm">
            <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50">
              <span className="font-medium">Overall Block Score</span>
              <Badge tone={STATUS_COLOR[selectedBlock.status].badge}>{selectedBlock.score}%</Badge>
            </div>
            <div className="flex items-center justify-between p-3 rounded-xl border border-slate-200">
              <span>On-time Tasks (40% weight)</span>
              <span className="font-semibold">{selectedBlock.onTimePct}%</span>
            </div>
            <div className="flex items-center justify-between p-3 rounded-xl border border-slate-200">
              <span>Campus Rating (30% weight)</span>
              <span className="font-semibold">{selectedBlock.ratingScore}%</span>
            </div>
            <div className="flex items-center justify-between p-3 rounded-xl border border-slate-200">
              <span>Complaint Score (30% weight)</span>
              <span className="font-semibold">{selectedBlock.complaintScore}% ({selectedBlock.openComplaints} open)</span>
            </div>
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
