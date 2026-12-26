import React, { useState } from 'react';
import { QrCode, CheckCircle2, AlertTriangle, CheckSquare } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { Card, Button, Badge, Modal, PhotoUpload } from '../../components/ui';
import { dataService } from '../../services/dataService';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

const CHECKLIST_ITEMS = ['Swept & mopped floor', 'Sanitized basins & fixtures', 'Emptied dustbins', 'Refilled soap & tissue'];

export function WorkerDashboard() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [tasks, setTasks] = useState(() => dataService.getTasks());
  const [complaints, setComplaints] = useState(() => dataService.getComplaints());
  const [activeTask, setActiveTask] = useState(null);
  const [qrInput, setQrInput] = useState('');
  const [qrVerified, setQrVerified] = useState(false);
  const [qrError, setQrError] = useState('');
  const [beforePhoto, setBeforePhoto] = useState('');
  const [afterPhoto, setAfterPhoto] = useState('');
  const [checked, setChecked] = useState([]);

  const zones = dataService.getZones();

  // Sort today's tasks by Priority = 40% usage + 35% complaints + 25% delay
  const sortedTasks = [...tasks]
    .filter((t) => t.status === 'pending' || t.status === 'in_progress' || t.status === 'rejected')
    .map((t) => ({ ...t, priorityScore: dataService.getTaskPriorityScore(t) }))
    .sort((a, b) => b.priorityScore - a.priorityScore);

  const rejectedTasks = sortedTasks.filter((t) => t.status === 'rejected');
  const assignedComplaints = complaints.filter((c) => c.status === 'assigned' || c.status === 'in_progress').slice(0, 5);

  const openTaskModal = (task) => {
    setActiveTask(task);
    setQrInput('');
    setQrVerified(false);
    setQrError('');
    setBeforePhoto('');
    setAfterPhoto('');
    setChecked([]);
  };

  const handleVerifyQR = (e) => {
    e.preventDefault();
    const zone = zones.find((z) => z.id === activeTask.zoneId);
    const expected = zone?.qrCode || activeTask.zoneId;
    if (qrInput.trim().toUpperCase() === expected.toUpperCase() || qrInput.trim().toUpperCase() === activeTask.zoneId.toUpperCase()) {
      setQrVerified(true);
      setQrError('');
      showToast('QR Verified! You may start cleaning.', 'success');
    } else {
      setQrError(`Wrong QR code! Expected ${expected}.`);
    }
  };

  const toggleCheck = (item) => {
    setChecked((prev) => (prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]));
  };

  const handleSubmitTask = () => {
    setTasks([...dataService.submitWorkerTask(activeTask.id, { beforePhoto, afterPhoto, checklistDone: checked }, user)]);
    setActiveTask(null);
    showToast('Task submitted for verification!', 'success');
  };

  const handleResolveComplaint = (id) => {
    setComplaints([...dataService.updateComplaintStatus(id, 'resolved', user)]);
    showToast('Complaint marked resolved!', 'success');
  };

  return (
    <AppShell title="My Tasks">
      <div className="max-w-xl mx-auto space-y-5">
        {/* Rejected Tasks Alert */}
        {rejectedTasks.length > 0 && (
          <Card className="bg-red-50 border-red-200 space-y-2">
            <div className="flex items-center gap-2 text-[#DC2626] font-semibold text-sm">
              <AlertTriangle className="w-5 h-5" /> Rejected Tasks ({rejectedTasks.length})
            </div>
            {rejectedTasks.map((t) => (
              <div key={t.id} className="p-3 rounded-xl bg-white border border-red-200 flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold">{t.title}</p>
                  <p className="text-xs text-[#DC2626]">Reason: {t.rejectionReason}</p>
                </div>
                <Button size="sm" onClick={() => openTaskModal(t)}>Re-do</Button>
              </div>
            ))}
          </Card>
        )}

        {/* Today's Tasks Sorted by Priority */}
        <div className="space-y-3">
          <h2 className="text-base font-semibold">Today&apos;s Tasks (By Priority)</h2>
          {sortedTasks.slice(0, 8).map((t) => (
            <Card key={t.id} className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-slate-500">{t.block} • Due {t.dueTime}</p>
                  <h3 className="text-base font-semibold text-[#0F172A]">{t.title}</h3>
                </div>
                <Badge tone={t.priorityScore >= 75 ? 'danger' : t.priorityScore >= 50 ? 'warning' : 'emerald'}>
                  Priority {t.priorityScore}
                </Badge>
              </div>
              <Button size="lg" className="w-full" onClick={() => openTaskModal(t)}>
                <QrCode className="w-5 h-5" /> Scan QR to Start
              </Button>
            </Card>
          ))}
        </div>

        {/* Assigned Complaints */}
        {assignedComplaints.length > 0 && (
          <div className="space-y-3">
            <h2 className="text-base font-semibold">Assigned Complaints</h2>
            {assignedComplaints.map((c) => (
              <Card key={c.id} className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">{c.title}</p>
                  <p className="text-xs text-slate-500">{c.block}</p>
                </div>
                <Button size="md" variant="secondary" onClick={() => handleResolveComplaint(c.id)}>
                  <CheckCircle2 className="w-4 h-4 text-[#16A34A]" /> Resolve
                </Button>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Worker Task Execution Modal */}
      <Modal open={Boolean(activeTask)} onClose={() => setActiveTask(null)} title={activeTask?.title || 'Task'}>
        {activeTask && !qrVerified && (
          <form onSubmit={handleVerifyQR} className="space-y-4">
            <p className="text-sm text-slate-600">
              Scan or enter the zone QR code to start. (Demo code: <strong>{zones.find((z) => z.id === activeTask.zoneId)?.qrCode || activeTask.zoneId}</strong>)
            </p>
            <input
              type="text"
              required
              value={qrInput}
              onChange={(e) => setQrInput(e.target.value)}
              placeholder="Enter QR code..."
              className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-sm"
            />
            {qrError && <p className="text-xs font-medium text-[#DC2626] bg-red-50 p-2.5 rounded-xl">{qrError}</p>}
            <Button type="submit" size="lg" className="w-full">Verify QR &amp; Start</Button>
          </form>
        )}

        {activeTask && qrVerified && (
          <div className="space-y-4">
            <PhotoUpload value={beforePhoto} onChange={setBeforePhoto} label="1. Before Photo" />

            <div className="space-y-2">
              <p className="text-sm font-medium">2. Cleaning Checklist</p>
              {CHECKLIST_ITEMS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => toggleCheck(item)}
                  className={`w-full min-h-[44px] px-3.5 rounded-xl border flex items-center gap-3 text-sm text-left cursor-pointer ${
                    checked.includes(item) ? 'bg-emerald-50 border-[#047857] text-[#047857] font-medium' : 'border-slate-200'
                  }`}
                >
                  <CheckSquare className="w-4 h-4 shrink-0" />
                  <span>{item}</span>
                </button>
              ))}
            </div>

            <PhotoUpload value={afterPhoto} onChange={setAfterPhoto} label="3. After Photo" />

            <Button size="lg" className="w-full" onClick={handleSubmitTask}>
              Submit Completed Task
            </Button>
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
