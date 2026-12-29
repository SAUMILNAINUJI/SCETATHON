import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock3,
  HardHat,
  MapPin,
  RefreshCw,
  UserCheck,
  UserRound,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import Modal from '../components/ui/Modal.jsx'
import TaskPhoto from '../components/tasks/TaskPhoto.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { api, getApiError } from '../lib/api.js'

const CONTRACTOR_FILTERS = [
  { key: 'unassigned', label: 'Needs worker' },
  { key: 'assigned', label: 'Assigned' },
  { key: 'in-progress', label: 'In progress' },
  { key: 'all', label: 'All work' },
]

const WORKER_FILTERS = [
  { key: 'todo', label: 'Assigned' },
  { key: 'in-progress', label: 'In progress' },
  { key: 'completed', label: 'Completed' },
  { key: 'all', label: 'All work' },
]

function statusTone(task) {
  if (task.isOverdue) return 'danger'
  if (task.status === 'completed') return 'success'
  if (task.status === 'in-progress' || task.status === 'pending-verification') return 'teal'
  if (task.status === 're-clean-required') return 'warning'
  return 'neutral'
}

export default function ContractorAssignWorkPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const isWorker = user.role === 'worker'
  const FILTERS = isWorker ? WORKER_FILTERS : CONTRACTOR_FILTERS

  const [tasks, setTasks] = useState([])
  const [filter, setFilter] = useState(isWorker ? 'todo' : 'all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [activeTask, setActiveTask] = useState(null)
  const [workers, setWorkers] = useState([])
  const [workersLoading, setWorkersLoading] = useState(false)
  const [assigningWorkerId, setAssigningWorkerId] = useState('')

  const loadTasks = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const { data } = await api.get('/tasks', { params: { limit: 100 } })
      setTasks(data.tasks || [])
    } catch (requestError) {
      setError(getApiError(requestError))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadTasks() }, [loadTasks])

  const counts = useMemo(() => {
    const active = tasks.filter((t) => t.status !== 'cancelled' && t.status !== 'completed')
    return {
      unassigned: active.filter((t) => !t.assignedWorker).length,
      assigned: active.filter((t) => Boolean(t.assignedWorker) && ['scheduled', 'pending', 're-clean-required'].includes(t.status)).length,
      inProgress: active.filter((t) => ['in-progress', 'pending-verification'].includes(t.status)).length,
      all: tasks.length,
    }
  }, [tasks])

  const filteredTasks = useMemo(() => {
    const list = tasks.filter((task) => {
      if (isWorker) {
        if (filter === 'todo') return ['scheduled', 'pending', 're-clean-required'].includes(task.status)
        if (filter === 'in-progress') return ['in-progress', 'pending-verification'].includes(task.status)
        if (filter === 'completed') return task.status === 'completed'
        return true
      }
      if (filter === 'unassigned') return !task.assignedWorker && !['completed', 'cancelled'].includes(task.status)
      if (filter === 'assigned') return Boolean(task.assignedWorker) && ['scheduled', 'pending', 're-clean-required'].includes(task.status)
      if (filter === 'in-progress') return ['in-progress', 'pending-verification'].includes(task.status)
      return true
    })
    return list.sort((a, b) => {
      const aCmp = a.complaint ? 0 : 1
      const bCmp = b.complaint ? 0 : 1
      if (aCmp !== bCmp) return aCmp - bCmp
      return new Date(a.scheduledAt) - new Date(b.scheduledAt)
    })
  }, [tasks, filter, isWorker])

  async function openTask(task) {
    const complaintId = task.complaint?._id || (typeof task.complaint === 'string' ? task.complaint : '')
    if (complaintId) {
      navigate(`/app/assign-work/${complaintId}`)
      return
    }
    if (isWorker) return
    setActiveTask(task)
    setWorkers([])
    setWorkersLoading(true)
    try {
      const { data } = await api.get('/tasks/eligible-workers', { params: { taskId: task.id } })
      setWorkers(data.workers || [])
    } catch (requestError) {
      toast.error(getApiError(requestError))
    } finally {
      setWorkersLoading(false)
    }
  }

  async function assignToWorker(worker) {
    if (!activeTask) return
    setAssigningWorkerId(worker._id)
    try {
      await api.patch(`/tasks/${activeTask.id}/assign-worker`, { workerId: worker._id })
      toast.success(`Assigned to ${worker.fullName}.`)
      setActiveTask(null)
      await loadTasks()
    } catch (requestError) {
      toast.error(getApiError(requestError))
    } finally {
      setAssigningWorkerId('')
    }
  }

  const canAssign = activeTask && ['scheduled', 'pending', 're-clean-required'].includes(activeTask.status)

  return (
    <div className="assign-work-page">
      <div className="dashboard-welcome">
        <div><h1>Assign work</h1></div>
        <Button variant="outline" size="sm" onClick={loadTasks} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'analytics-spin' : ''} /> Refresh
        </Button>
      </div>

      <div className="assign-kpi-row">
        <Card className="kpi-card">
          <div className="kpi-card-head">
            <span className="kpi-card-label">Needs worker</span>
            <span className="kpi-card-icon kpi-icon-danger"><AlertTriangle size={17} strokeWidth={2.1} /></span>
          </div>
          <div className="kpi-card-body"><strong className={`kpi-card-value ${counts.unassigned ? 'kpi-value-danger' : ''}`}>{counts.unassigned}</strong></div>
        </Card>
        <Card className="kpi-card">
          <div className="kpi-card-head">
            <span className="kpi-card-label">Assigned</span>
            <span className="kpi-card-icon kpi-icon-blue"><UserCheck size={17} strokeWidth={2.1} /></span>
          </div>
          <div className="kpi-card-body"><strong className="kpi-card-value">{counts.assigned}</strong></div>
        </Card>
        <Card className="kpi-card">
          <div className="kpi-card-head">
            <span className="kpi-card-label">In progress</span>
            <span className="kpi-card-icon kpi-icon-teal"><ClipboardList size={17} strokeWidth={2.1} /></span>
          </div>
          <div className="kpi-card-body"><strong className="kpi-card-value">{counts.inProgress}</strong></div>
        </Card>
      </div>

      <div className="assign-filter-pills" role="tablist" aria-label="Work filter">
        {FILTERS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={filter === item.key}
            className={`assign-filter-pill ${filter === item.key ? 'assign-filter-pill-active' : ''}`}
            onClick={() => setFilter(item.key)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error && <div className="auth-error" role="alert">{error}</div>}

      {loading ? (
        <div className="table-state" role="status">Loading assigned work…</div>
      ) : filteredTasks.length === 0 ? (
        <Card className="heatmap-empty-card">
          <CheckCircle2 size={24} />
          <b>No work items in this filter</b>
          <span>Switch filters above to see other assigned tasks.</span>
        </Card>
      ) : (
        <div className="assign-work-grid">
          {filteredTasks.map((task) => {
            const complaintId = task.complaint?._id || (typeof task.complaint === 'string' ? task.complaint : '')
            return (
              <div
                key={task.id}
                className={`assign-work-card ${complaintId ? 'awc-complaint' : ''}`}
              >
                <div className="awc-top">
                  <div className="awc-badges">
                    {complaintId && <Badge tone="warning">Complaint</Badge>}
                    <Badge tone={statusTone(task)} dot>
                      {task.isOverdue ? 'Overdue' : task.status.replaceAll('-', ' ')}
                    </Badge>
                  </div>
                  <span className="awc-due">
                    <Clock3 size={12} />
                    {new Date(task.scheduledAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <strong className="awc-title">{task.title}</strong>
                <span className="awc-place">
                  <MapPin size={13} />
                  {task.resource?.name || 'Campus resource'}
                </span>
                <div className="awc-footer">
                  <span className={`awc-worker ${!task.assignedWorker ? 'awc-unassigned' : ''}`}>
                    <UserRound size={13} />
                    {task.assignedWorker?.fullName || (isWorker ? 'Assigned to you' : 'No worker assigned')}
                  </span>
                  <Button
                    size="sm"
                    variant={complaintId ? 'primary' : 'outline'}
                    onClick={() => openTask(task)}
                  >
                    Open Task <ArrowRight size={13} />
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <Modal
        open={Boolean(activeTask)}
        onClose={() => setActiveTask(null)}
        title={activeTask?.assignedWorker ? 'Change assigned worker' : 'Assign work to a worker'}
        className="admin-modal"
      >
        {activeTask && (
          <div className="assign-modal-body">
            <div className="cal-task-detail-head">
              <div>
                <b>{activeTask.title}</b>
                <small>{activeTask.resource?.name} · {activeTask.resource?.resourceId}</small>
              </div>
              <Badge tone={statusTone(activeTask)} dot>{activeTask.status.replaceAll('-', ' ')}</Badge>
            </div>

            {activeTask.complaint && (
              <div className="assign-complaint-preview">
                <p>{activeTask.complaint.description}</p>
                {activeTask.complaint.photos?.[0] && (
                  <TaskPhoto
                    photo={{ ...activeTask.complaint.photos[0], path: activeTask.complaint.photos[0].url }}
                    label="Complaint photo"
                  />
                )}
              </div>
            )}

            <div className="assign-workers-section">
              <h3><HardHat size={15} /> Your workers</h3>
              {!canAssign ? (
                <p className="inspect-muted">This work item is already {activeTask.status.replaceAll('-', ' ')} and cannot be reassigned.</p>
              ) : workersLoading ? (
                <div className="table-state" role="status">Loading workers…</div>
              ) : workers.length === 0 ? (
                <p className="inspect-muted">No active workers are assigned to your contractor account yet.</p>
              ) : (
                <ul className="assign-workers-list">
                  {workers.map((worker) => {
                    const isCurrent = activeTask.assignedWorker?._id === worker._id
                    return (
                      <li key={worker._id} className={`assign-worker-row ${isCurrent ? 'awr-current' : ''}`}>
                        <span className="inspect-avatar inspect-avatar-amber"><UserRound size={16} /></span>
                        <div className="awr-info">
                          <b>{worker.fullName}</b>
                          <small>{worker.employeeId ? `${worker.employeeId} · ` : ''}{worker.email}</small>
                        </div>
                        <Button
                          size="sm"
                          variant={isCurrent ? 'outline' : 'primary'}
                          disabled={isCurrent || Boolean(assigningWorkerId)}
                          onClick={() => assignToWorker(worker)}
                        >
                          {assigningWorkerId === worker._id ? 'Assigning…' : isCurrent ? 'Assigned' : 'Assign'}
                        </Button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
