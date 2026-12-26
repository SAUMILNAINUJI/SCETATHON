import React from 'react';
import { FastForward } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { Card, Button } from '../components/ui';
import { apiClient } from '../services/apiClient';
import { useToast } from '../context/ToastContext';

export function AdminSettings() {
  const { showToast } = useToast();

  const handleSimulateTime = async () => {
    const res = await apiClient.post('/settings/simulate-time');
    showToast(
      `Simulated +60 mins: ${res.data.reminded} supervisor reminder(s), ${res.data.escalated} escalated to Admin.`,
      res.data.escalated > 0 ? 'warning' : 'info'
    );
  };

  return (
    <AppShell title="Admin Settings">
      <div className="max-w-2xl space-y-6">
        <Card className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-[#0F172A]">SLA &amp; Escalation Simulation</h2>
            <p className="text-sm text-slate-600 mt-1">
              Advance SLA evaluation to trigger supervisor reminders and Admin escalations on overdue complaints in MongoDB.
            </p>
          </div>
          <Button variant="secondary" onClick={handleSimulateTime}>
            <FastForward className="w-4 h-4 text-[#059669]" />
            Simulate time passing (+60m)
          </Button>
        </Card>
      </div>
    </AppShell>
  );
}
