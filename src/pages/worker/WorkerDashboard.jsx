import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { QrCode, Clock, MapPin, AlertTriangle, CheckSquare } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { Card, Button, Badge, Modal, PhotoUpload, Stepper, SkeletonLoader, ErrorState, EmptyState } from '../../components/ui';
import { QrScanner } from '../../components/shared/QrScanner';
import { apiClient } from '../../services/apiClient';
import { offlineQueue } from '../../services/offlineQueue';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

const CHECKLIST_ITEMS = ['Swept & mopped floor', 'Sanitized basins & fixtures', 'Emptied dustbins', 'Refilled soap & tissue'];
const PRIORITY_RANK = { high: 3, normal: 2, low: 1 };
const PRIORITY_STYLE = {
  high: { border: 'border-l-4 border-l-[#E11D48]', badge: 'danger', label: 'High' },
  normal: { border: 'border-l-4 border-l-[#F59E0B]', badge: 'warning', label: 'Medium' },
  low: { border: 'border-l-4 border-l-[#059669]', badge: 'success', label: 'Low' },
};

export function WorkerDashboard() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [tab, setTab] = useState('todo'); // todo | review | done
  const [activeTask, setActiveTask] = useState(null);
  const [wizardStep, setWizardStep] = useState(1); // 1: Before, 2: Checklist, 3: After
  const [scannerOpen, setScannerOpen] = useState(false);
  const [beforePhoto, setBeforePhoto] = useState('');
  const [afterPhoto, setAfterPhoto] = useState('');
  const [checked, setChecked] = useState([]);

  const tasksQ = useQuery({ queryKey: ['wrk-tasks'], queryFn: () => apiClient.get('/tasks?limit=50').then((r) => r.data.items), refetchInterval: 10000 });
  const resQ = useQuery({ queryKey: ['wrk-resources'], queryFn: () => apiClient.get('/resources?limit=100').then((r) => r.data.items) });

  if (tasksQ.isLoading) return <AppShell title="My Tasks"><SkeletonLoader rows={4} /></AppShell>;
  if (tasksQ.isError) return <AppShell title="My Tasks"><ErrorState onRetry={tasksQ.refetch} /></AppShell>;

  const tasks = tasksQ.data || [];
  const zones = resQ.data || [];

  const todoTasks = tasks
    .filter((t) => t.status === 'pending' || t.status === 'in_progress' || t.status === 'rejected')
    .sort((a, b) => {
      if (a.status === 'rejected' && b.status !== 'rejected') return -1;
      if (b.status === 'rejected' && a.status !== 'rejected') return 1;
      return (PRIORITY_RANK[b.priority] || 2) - (PRIORITY_RANK[a.priority] || 2);
    });
  const reviewTasks = tasks.filter((t) => t.status === 'completed');
  const doneTasks = tasks.filter((t) => t.status === 'verified');

  const totalCount = tasks.length || 1;
  const doneCount = doneTasks.length + reviewTasks.length;
  const remainingCount = todoTasks.length;
  const pct = Math.round((doneCount / totalCount) * 100);
  const dashOffset = 157 - (157 * pct) / 100;

  const openTaskModal = (task) => {
    setActiveTask(task);
    setWizardStep(1);
    setScannerOpen(true);
    setBeforePhoto('');
    setAfterPhoto('');
    setChecked([]);
  };

  const validateWorkerQR = (code) => {
    if (!activeTask) return { ok: false, message: 'QR not recognised' };
    const zone = zones.find((z) => z._id === activeTask.resourceId);
    const expected = zone?.qrCode || zone?.code || '';
    if (expected && code.trim().toUpperCase() === expected.toUpperCase()) {
      return { ok: true, value: code };
    }
    return { ok: false, message: 'Wrong QR code for this task location' };
  };

  const toggleCheck = (item) => {
    setChecked((prev) => (prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]));
  };

  const handleSubmitTask = async () => {
    const payload = { beforePhoto, afterPhoto, checklistDone: checked };
    if (!navigator.onLine) {
      await offlineQueue.enqueue('SUBMIT_TASK', { taskId: activeTask._id, data: payload }, user);
      setActiveTask(null);
      showToast('Offline: saved to Pending sync queue.', 'warning');
      return;
    }
    await apiClient.post(`/tasks/${activeTask._id}/submit`, payload);
    setActiveTask(null);
    qc.invalidateQueries({ queryKey: ['wrk-tasks'] });
    showToast('Task submitted for verification!', 'success');
  };

  const visibleList = tab === 'todo' ? todoTasks : tab === 'review' ? reviewTasks : doneTasks;

  return (
    <AppShell title="My Tasks">
      <div className="max-w-xl mx-auto space-y-5">
        {/* Gradient Header with Progress Ring */}
        <Card className="p-5 rounded-3xl bg-gradient-to-br from-[#064E3B] via-[#059669] to-[#0D9488] text-white border-0 space-y-4">
          <div>
            <p className="text-xs text-emerald-100">{user?.block || 'Campus'} • Today</p>
            <h2 className="text-2xl font-bold font-[Poppins]">Hi {user?.name?.split(' ')[0]}</h2>
          </div>
          <div className="p-3.5 rounded-2xl bg-white/10 backdrop-blur-xs flex items-center gap-4">
            <div className="relative w-14 h-14 flex items-center justify-center shrink-0">
              <svg className="w-14 h-14 -rotate-90" viewBox="0 0 60 60">
                <circle cx="30" cy="30" r="25" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="5" />
                <circle cx="30" cy="30" r="25" fill="none" stroke="#10B981" strokeWidth="5" strokeDasharray="157" strokeDashoffset={dashOffset} strokeLinecap="round" />
              </svg>
              <span className="absolute text-xs font-bold">{doneCount}/{tasks.length}</span>
            </div>
            <div>
              <p className="text-sm font-semibold">{doneCount} done · {remainingCount} remaining</p>
              <p className="text-xs text-emerald-100">Start with the high priority one</p>
            </div>
          </div>
        </Card>

        {/* Tabs */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-slate-200/70">
          {[
            { key: 'todo', label: `To do ${todoTasks.length}` },
            { key: 'review', label: `In review ${reviewTasks.length}` },
            { key: 'done', label: `Done ${doneTasks.length}` },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`min-h-[40px] rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                tab === t.key ? 'bg-white text-[#059669] shadow-xs' : 'text-slate-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Task Cards */}
        <div className="space-y-3">
          {visibleList.length === 0 ? (
            <EmptyState title="No tasks in this tab" />
          ) : (
            visibleList.map((t, idx) => {
              const zone = zones.find((z) => z._id === t.resourceId);
              const p = PRIORITY_STYLE[t.priority] || PRIORITY_STYLE.normal;
              return (
                <Card key={t._id} className={`space-y-3 ${p.border}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <span className="w-7 h-7 rounded-lg bg-emerald-50 text-[#059669] font-bold text-xs flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <div>
                        <h3 className="text-base font-semibold text-[#0F172A]">{t.title}</h3>
                        <p className="text-xs text-slate-500 inline-flex items-center gap-1 mt-0.5">
                          <MapPin className="w-3.5 h-3.5" />
                          {t.block} {zone?.floor ? `• ${zone.floor}` : ''} {zone?.roomNumber ? `• ${zone.roomNumber}` : ''}
                        </p>
                      </div>
                    </div>
                    <Badge tone={p.badge}>{p.label}</Badge>
                  </div>

                  {t.status === 'rejected' && t.rejectionReason && (
                    <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-[#E11D48] flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>Rejected: {t.rejectionReason}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                    <span className="text-xs text-slate-500 inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" /> Due {t.dueTime}
                    </span>
                    {tab === 'todo' && (
                      <Button size="sm" onClick={() => openTaskModal(t)}>
                        <QrCode className="w-4 h-4" /> Scan to start
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })
          )}
        </div>
      </div>

      {/* 4-Step Wizard Modal */}
      <Modal open={Boolean(activeTask) && !scannerOpen} onClose={() => setActiveTask(null)} title={activeTask?.title || 'Task'}>
        {activeTask && (
          <div className="space-y-5">
            <Stepper steps={['Scan', 'Before', 'Checklist', 'After']} currentStep={wizardStep} />

            {wizardStep === 1 && (
              <div className="space-y-4">
                <PhotoUpload value={beforePhoto} onChange={setBeforePhoto} label="Step 2: Before Photo" />
                <Button className="w-full" disabled={!beforePhoto} onClick={() => setWizardStep(2)}>Next: Checklist</Button>
              </div>
            )}

            {wizardStep === 2 && (
              <div className="space-y-3">
                <p className="text-sm font-medium">Step 3: Cleaning Checklist</p>
                {CHECKLIST_ITEMS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => toggleCheck(item)}
                    className={`w-full min-h-[44px] px-3.5 rounded-xl border flex items-center gap-3 text-sm text-left cursor-pointer ${
                      checked.includes(item) ? 'bg-emerald-50 border-[#059669] text-[#059669] font-medium' : 'border-slate-200'
                    }`}
                  >
                    <CheckSquare className="w-4 h-4 shrink-0" />
                    <span>{item}</span>
                  </button>
                ))}
                <Button className="w-full" disabled={checked.length < CHECKLIST_ITEMS.length} onClick={() => setWizardStep(3)}>Next: After Photo</Button>
              </div>
            )}

            {wizardStep === 3 && (
              <div className="space-y-4">
                <PhotoUpload value={afterPhoto} onChange={setAfterPhoto} label="Step 4: After Photo" />
                <Button size="lg" className="w-full" disabled={!afterPhoto} onClick={handleSubmitTask}>Submit Completed Task</Button>
              </div>
            )}
          </div>
        )}
      </Modal>

      <QrScanner
        open={scannerOpen}
        onClose={() => { setScannerOpen(false); setActiveTask(null); }}
        validateCode={validateWorkerQR}
        onScan={() => { setScannerOpen(false); setWizardStep(1); showToast('QR Verified! Upload Before photo.', 'success'); }}
      />
    </AppShell>
  );
}
