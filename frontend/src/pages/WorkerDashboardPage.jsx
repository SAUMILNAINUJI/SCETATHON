import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Activity,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock3,
  MapPin,
  RefreshCw,
  TrendingUp,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import { api } from '../lib/api.js'

function getGreeting() {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

function statusTone(status) {
  if (status === 'completed') return 'success'
  if (status === 'in-progress' || status === 'pending-verification') return 'teal'
  if (status === 're-clean-required') return 'danger'
  return 'warning'
}

export default function WorkerDashboardPage({ user }) {
  const navigate = useNavigate()
  const [tasks, setTasks] = useState([])
  const [loading, setLoading] = useState(true)

  const loadTasks = useCallback(async () => {
    setLoading(true)
    try {
      const { data } = await api.get('/tasks', { params: { limit: 50 } })
      setTasks(data.tasks || [])
    } catch {
      setTasks([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadTasks() }, [loadTasks])

  const stats = useMemo(() => {
    const active = tasks.filter((t) => ['scheduled', 'pending', 're-clean-required'].includes(t.status)).length
    const inProgress = tasks.filter((t) => ['in-progress', 'pending-verification'].includes(t.status)).length
    const completed = tasks.filter((t) => t.status === 'completed').length
    const checkedIn = tasks.filter((t) => Boolean(t.resourceVerifiedAt || t.startedAt || t.status === 'completed' || t.status === 'pending-verification')).length
    const attendancePct = tasks.length > 0 ? Math.round((checkedIn / tasks.length) * 100) : 0
    return { active, inProgress, completed, attendancePct }
  }, [tasks])

  const complaintTasks = useMemo(
    () => tasks.filter((t) => t.complaint).sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt)),
    [tasks],
  )
  const displayList = complaintTasks.length > 0 ? complaintTasks : tasks

  const firstName = (user?.fullName || 'Worker').trim().split(/\s+/)[0]
  const initials = (user?.fullName || 'W').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()
  const todayLabel = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })

  return (
    <div className="wrk-dash">
      {/* Greeting Banner */}
      <Card className="wrk-hero">
        <div className="wrk-hero-left">
          <div className="wrk-avatar">{initials}</div>
          <div>
            <div className="wrk-hero-meta">
              <span className="wrk-live-pill"><i /> SCET Campus · {todayLabel}</span>
              {user.employeeId && <span className="wrk-id-pill">{user.employeeId}</span>}
            </div>
            <h1>{getGreeting()}, {firstName}</h1>
            <small>Cleaning Staff · i-Swachh SCET</small>
          </div>
        </div>
        <Button onClick={() => navigate('/app/assign-work')}>
          <ClipboardList size={15} /> View Assigned Work
        </Button>
      </Card>

      {/* 4 Live KPI Cards */}
      <div className="wrk-kpi-grid">
        <Card className="wrk-kpi-card">
          <div className="wrk-kpi-top">
            <span>ASSIGNED TASKS</span>
            <Calendar size={16} />
          </div>
          <div className="wrk-kpi-val">
            <strong>{loading ? '—' : stats.active}</strong>
            <span>Active</span>
          </div>
          <small>Scheduled work</small>
        </Card>

        <Card className="wrk-kpi-card">
          <div className="wrk-kpi-top">
            <span>IN PROGRESS</span>
            <Activity size={16} />
          </div>
          <div className="wrk-kpi-val">
            <strong>{loading ? '—' : stats.inProgress}</strong>
            <span>Ongoing</span>
          </div>
          <small>Field work active</small>
        </Card>

        <Card className="wrk-kpi-card">
          <div className="wrk-kpi-top">
            <span>COMPLETED</span>
            <CheckCircle2 size={16} />
          </div>
          <div className="wrk-kpi-val">
            <strong>{loading ? '—' : stats.completed}</strong>
            <span>Total</span>
          </div>
          <small>Verified &amp; done</small>
        </Card>

        <Card className="wrk-kpi-card">
          <div className="wrk-kpi-top">
            <span>ATTENDANCE</span>
            <TrendingUp size={16} />
          </div>
          <div className="wrk-kpi-val">
            <strong>{loading ? '—' : `${stats.attendancePct}%`}</strong>
            <span>QR Verified</span>
          </div>
          <small>Check-in compliance</small>
        </Card>
      </div>

      {/* Today's Assigned Work */}
      <Card className="wrk-ops-card">
        <div className="sup-panel-head">
          <div>
            <h2>Today&apos;s Assigned Work</h2>
            <small>Tap Open Task to view details, scan QR for attendance, and upload evidence</small>
          </div>
          <div className="sup-panel-actions">
            <button
              type="button"
              className="stud-refresh-btn"
              aria-label="Refresh assigned work"
              disabled={loading}
              onClick={loadTasks}
            >
              <RefreshCw size={14} className={loading ? 'analytics-spin' : ''} />
            </button>
            <Link to="/app/assign-work" className="task-overview-link">
              All work <ArrowRight size={14} />
            </Link>
          </div>
        </div>

        {loading && !tasks.length ? (
          <div className="table-state" role="status">Loading your assigned tasks…</div>
        ) : displayList.length === 0 ? (
          <div className="sup-empty">
            <CheckCircle2 size={22} />
            <span>No work assigned to you yet.</span>
          </div>
        ) : (
          <div className="wrk-task-list">
            {displayList.slice(0, 6).map((task) => {
              const complaintId = task.complaint?._id || (typeof task.complaint === 'string' ? task.complaint : '')
              return (
                <div key={task.id} className="wrk-task-row">
                  <div className="wrk-tr-body">
                    <div className="wrk-tr-badges">
                      <span className="sup-cr-id">{(complaintId || task.id).slice(-6).toUpperCase()}</span>
                      <Badge tone={statusTone(task.status)} dot>{task.status.replaceAll('-', ' ')}</Badge>
                    </div>
                    <b>{task.title}</b>
                    <div className="wrk-tr-meta">
                      <span><MapPin size={12} /> {task.resource?.name || 'Campus resource'}</span>
                      <span><Clock3 size={12} /> {new Date(task.scheduledAt).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                  </div>
                  {complaintId ? (
                    <Link to={`/app/assign-work/${complaintId}`} className="button button-primary button-sm">
                      Open Task <ArrowRight size={13} />
                    </Link>
                  ) : (
                    <Link to="/app/assign-work" className="button button-outline button-sm">
                      View <ArrowRight size={13} />
                    </Link>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </Card>
    </div>
  )
}
