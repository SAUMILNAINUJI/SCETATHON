import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FileDown, FileSpreadsheet } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { Card, Button, SkeletonLoader, ErrorState } from '../../components/ui';
import { apiClient } from '../../services/apiClient';
import { exportToPDF, exportToExcel } from '../../services/exportService';
import { useToast } from '../../context/ToastContext';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';

export function AdminReports() {
  const { showToast } = useToast();
  const [fromDate, setFromDate] = useState('2026-12-20');
  const [toDate, setToDate] = useState('2026-12-26');

  const repQ = useQuery({ queryKey: ['reports'], queryFn: () => apiClient.get('/reports').then((r) => r.data) });
  const cmpQ = useQuery({ queryKey: ['complaints-export'], queryFn: () => apiClient.get('/complaints?limit=100').then((r) => r.data.items) });

  if (repQ.isLoading) return <AppShell title="Reports & Analytics"><SkeletonLoader rows={4} /></AppShell>;
  if (repQ.isError) return <AppShell title="Reports & Analytics"><ErrorState onRetry={repQ.refetch} /></AppShell>;

  const blockStats = repQ.data?.blocks || [];
  const complaints = cmpQ.data || [];

  const handlePDF = () => {
    exportToPDF({
      title: 'i-Swachh SCET — Sanitation Report',
      subtitle: `Period: ${fromDate} to ${toDate}`,
      headers: ['Block', 'Score', 'Status', 'On-Time %', 'Open Complaints'],
      rows: blockStats.map((b) => [b.block, `${b.score}%`, b.status.toUpperCase(), `${b.onTimePct}%`, b.openComplaints]),
      filename: 'iswachh-scet-report.pdf',
    });
    showToast('PDF report downloaded', 'success');
  };

  const handleExcel = () => {
    exportToExcel({
      sheets: [{ name: 'Block Scores', data: blockStats }, { name: 'Complaints', data: complaints }],
      filename: 'iswachh-scet-report.xlsx',
    });
    showToast('Excel report downloaded', 'success');
  };

  return (
    <AppShell title="Reports & Analytics">
      <div className="space-y-6">
        <Card className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <div><label className="block text-xs font-medium text-slate-500 mb-1">From Date</label><input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm" /></div>
            <div><label className="block text-xs font-medium text-slate-500 mb-1">To Date</label><input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm" /></div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={handlePDF}><FileDown className="w-4 h-4" /> Export PDF</Button>
            <Button onClick={handleExcel}><FileSpreadsheet className="w-4 h-4" /> Export Excel</Button>
          </div>
        </Card>

        <Card className="space-y-4">
          <h2 className="text-base font-semibold">Block Sanitation Score Comparison</h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={blockStats}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="block" />
                <YAxis domain={[0, 100]} />
                <Tooltip />
                <Bar dataKey="score" fill="#059669" radius={[8, 8, 0, 0]} name="Block Score %" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    </AppShell>
  );
}
