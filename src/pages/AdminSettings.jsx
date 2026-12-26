import React from 'react';
import { RotateCcw, FastForward } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { Card, Button } from '../components/ui';
import { dataService } from '../services/dataService';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export function AdminSettings() {
  const { user } = useAuth();
  const { showToast, confirm } = useToast();

  const handleSimulateTime = () => {
    const res = dataService.simulateTimePassing(60, user);
    showToast(
      `Simulated +60 mins: ${res.reminded} supervisor reminder(s), ${res.escalated} escalated to Admin.`,
      res.escalated > 0 ? 'warning' : 'info'
    );
  };

  const handleReset = async () => {
    const ok = await confirm({
      title: 'Reset Demo Data',
      message: 'This will restore all zones, tasks, complaints, ratings, and audit logs to the initial seed state. Continue?',
      confirmText: 'Reset demo data',
      tone: 'danger',
    });
    if (!ok) return;
    dataService.resetDemoData();
    showToast('Demo data has been reset to initial seed state.', 'success');
  };

  return (
    <AppShell title="Admin Settings">
      <div className="max-w-2xl space-y-6">
        <Card className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-[#0F172A]">Demo Data Management</h2>
            <p className="text-sm text-slate-600 mt-1">
              Restore Block A (Green), Block B (Yellow), Block C (Red), 25 tasks, 20 complaints,
              and audit logs back to their original seeded values.
            </p>
          </div>
          <Button variant="danger" onClick={handleReset}>
            <RotateCcw className="w-4 h-4" />
            Reset demo data
          </Button>
        </Card>

        <Card className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-[#0F172A]">SLA &amp; Escalation Simulation</h2>
            <p className="text-sm text-slate-600 mt-1">
              Advance time by 60 minutes to trigger supervisor reminders and Admin escalations on overdue complaints.
            </p>
          </div>
          <Button variant="secondary" onClick={handleSimulateTime}>
            <FastForward className="w-4 h-4 text-[#047857]" />
            Simulate time passing (+60m)
          </Button>
        </Card>
      </div>
    </AppShell>
  );
}
