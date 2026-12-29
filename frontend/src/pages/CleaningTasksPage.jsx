import { lazy, Suspense, useEffect, useState } from 'react'
import { AlertTriangle, ArrowRight, Bell, CalendarClock, CheckCircle2, Clock3, HardHat, ShieldCheck, UserRound } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import Modal from '../components/ui/Modal.jsx'
import SelectField from '../components/ui/SelectField.jsx'
import TaskPhoto from '../components/tasks/TaskPhoto.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { api, getApiError } from '../lib/api.js'

const SubmissionReviewDialog = lazy(() => import('../components/tasks/SubmissionReviewDialog.jsx'))
const WorkerTaskDialog = lazy(() => import('../components/tasks/WorkerTaskDialog.jsx'))
const WorkerTasksView = lazy(() => import('../components/tasks/WorkerTasksView.jsx'))

const workspaceCopy = {
  admin: 'Review scheduled tasks, priorities, and contractor assignments.',
  supervisor: 'Review cleaning evidence, manage re-clean decisions, and inspect the campus audit trail.',
  contractor: 'Assign your company’s open cleaning tasks to your active workers.',
  worker: 'Review your assigned cleaning work and submit completed hygiene checks.',
}
const statusNames = {
  scheduled: 'Scheduled',
  pending: 'Pending',
  'in-progress': 'In progress',
  'pending-verification': 'Awaiting verification',
  're-clean-required': 'Re-clean required',
  completed: 'Completed',
  cancelled: 'Cancelled',
}
const priorityTier = (score) => score >= 80 ? 'critical' : score >= 60 ? 'high' : score >= 35 ? 'medium' : 'low'
const priorityMax = { usage: 40, complaints: 35, delay: 25 }

function eligibleContractor(contractor, task, resourceMap) {
  const assigned = new Set((contractor.assignedAreas || []).map((area) => area.id || area._id))
  let resource = resourceMap.get(task.resource?._id) || task.resource
  while (resource) {
    if (assigned.has(resource._id)) return true
    const parentId = typeof resource.parent === 'object' ? resource.parent?._id : resource.parent
    resource = parentId ? (resourceMap.get(parentId) || resource.parent) : null
  }
  return false
}

function TaskActionDialog({ open, onClose, mode, task, workers, contractors, onSaved }) {
  const [selectedId, setSelectedId] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    setSelectedId(mode === 'contractor' ? task?.assignedContractor?._id || '' : task?.assignedWorker?._id || '')
    setError('')
  }, [open, task, mode])

  async function submit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      if (mode === 'worker') {
        await api.patch(`/tasks/${task.id}/assign-worker`, { workerId: selectedId })
      } else {
        await api.patch(`/admin/tasks/${task.id}/contractor`, { contractorId: selectedId })
      }
      toast.success('Task assignment updated.')
      onSaved()
      onClose()
    } catch (requestError) {
      const message = getApiError(requestError)
      setError(message)
      toast.error(message)
    } finally {
      setSaving(false)
    }
  }

  const title = mode === 'worker' ? 'Assign task to a worker' : 'Assign task to a contractor'
  return (
    <Modal open={open} onClose={onClose} title={title} className="admin-modal">
      {task && <div className="task-action-summary"><b>{task.title}</b><span>{task.resource?.name} · {new Date(task.scheduledAt).toLocaleString()}</span></div>}
      <form className="admin-modal-form" onSubmit={submit}>
        {mode === 'worker' && <SelectField label="Active worker" value={selectedId} onChange={(event) => setSelectedId(event.target.value)} required>
          <option value="">Select a worker</option>{workers.map((worker) => <option value={worker._id} key={worker._id}>{worker.fullName} · {worker.employeeId || worker.email}</option>)}
        </SelectField>}
        {mode === 'contractor' && <SelectField label="Active contractor assigned to this area" value={selectedId} onChange={(event) => setSelectedId(event.target.value)} required>
          <option value="">Select a contractor</option>{contractors.map((contractor) => <option value={contractor.id} key={contractor.id}>{contractor.fullName} · {contractor.email}</option>)}
        </SelectField>}
        {error && <div className="auth-error" role="alert">{error}</div>}
        <div className="modal-actions"><Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button><Button type="submit" disabled={saving || !selectedId}>{saving ? 'Saving…' : 'Assign task'}</Button></div>
      </form>
    </Modal>
  )
}

function TaskCard({ task, role, onAction }) {
  const isRejected = task.status === 're-clean-required' && task.latestSubmission?.status === 'rejected'
  const statusLabel = task.isOverdue ? 'Overdue' : isRejected ? 'Rejected' : statusNames[task.status] || task.status
  const statusTone = task.isOverdue || isRejected ? 'warning' : task.status === 'completed' ? 'success' : task.status === 'cancelled' ? 'neutral' : 'teal'
  const canAssign = ['scheduled', 'pending', 're-clean-required'].includes(task.status)
  const canReview = ['pending-verification', 're-clean-required'].includes(task.status) && Boolean(task.latestSubmission)
  return (
    <article className="cleaning-task-card">
      <div className="cleaning-task-main">
        <span className={`task-priority-icon priority-${priorityTier(task.priorityScore)}`}>
          {task.isOverdue ? <AlertTriangle size={17} /> : task.status === 'completed' ? <CheckCircle2 size={17} /> : <CalendarClock size={17} />}
        </span>
        <div className="cleaning-task-copy">
          <div className="cleaning-task-title-line"><h3>{task.title}</h3><Badge tone={statusTone} dot>{statusLabel}</Badge></div>
          <p>{task.resource?.name || 'Campus resource'} <span>·</span> {task.resource?.resourceId || 'No resource ID'}</p>
          <div className="cleaning-task-assignees">
            <span><HardHat size={12} /> {task.assignedContractor?.fullName || 'Contractor unassigned'}</span>
            <span><UserRound size={12} /> {task.assignedWorker?.fullName || 'Worker unassigned'}</span>
          </div>
          {task.complaint && <div className="complaint-task-card-context">
            <Badge tone="warning">Complaint</Badge>
            <p>{task.complaint.description}</p>
            {task.complaint.photos?.[0] && <TaskPhoto photo={{ ...task.complaint.photos[0], path: task.complaint.photos[0].url }} label="Student report photo" />}
          </div>}
        </div>
      </div>
      <div className="cleaning-task-side">
        <span className={`task-priority-score priority-text-${priorityTier(task.priorityScore)}`}>{task.priorityScore}<small>/100</small></span>
        <small className="task-due-time">{new Date(task.scheduledAt).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</small>
        <div className="task-priority-breakdown">
          {Object.entries(task.priorityFactors || {}).map(([factor, score]) => <span key={factor}><i>{factor}</i><b>{score}/{priorityMax[factor]}</b></span>)}
        </div>
        {((
          (role === 'admin' && canAssign)
          || (role === 'contractor' && canAssign)
          || (role === 'supervisor' && canAssign && Boolean(task.assignedContractor))
          || role === 'worker'
          || (['contractor', 'supervisor', 'admin'].includes(role) && canReview)
        ) && (
          <div className="cleaning-task-actions">
            {role === 'admin' && canAssign && <Button size="sm" variant="outline" onClick={() => onAction('contractor', task)}>Assign contractor</Button>}
            {['contractor', 'supervisor', 'admin'].includes(role) && canAssign && task.assignedContractor && <Button size="sm" variant="outline" onClick={() => onAction('worker', task)}>{task.assignedWorker ? 'Reassign worker' : 'Assign worker'}</Button>}
            {role === 'worker' && <Button size="sm" onClick={() => onAction('worker-workflow', task)}>Open task</Button>}
            {['contractor', 'supervisor', 'admin'].includes(role) && canReview && <Button size="sm" variant="outline" onClick={() => onAction('review', task)}>Review evidence</Button>}
          </div>
        ))}
      </div>
    </article>
  )
}

function NotificationsCard({ notifications, unreadCount, onRead, busyId }) {
  return (
    <Card className="task-notifications-card">
      <div className="panel-heading"><div><h2>Notifications</h2></div><Badge tone={unreadCount ? 'warning' : 'neutral'}>{unreadCount} unread</Badge></div>
      {notifications.length ? <div className="task-notification-list">{notifications.map((notification) => (
        <article className={`task-notification ${notification.readAt ? '' : 'task-notification-unread'}`} key={notification._id}>
          <span className="task-notification-icon"><Bell size={14} /></span>
          <div><p>{notification.message}</p><small>{notification.task?.resource?.name || notification.task?.title || 'Cleaning task'} · {new Date(notification.createdAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</small></div>
          {!notification.readAt && <button type="button" onClick={() => onRead(notification)} disabled={busyId === notification._id} aria-label="Mark assignment notification as read">{busyId === notification._id ? 'Saving…' : 'Mark read'}</button>}
        </article>
      ))}</div> : <p className="task-notification-empty">New task assignments will show up here.</p>}
    </Card>
  )
}

export default function CleaningTasksPage() {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const filterKey = `iswachh-task-filters-${user.role}`
  const savedFilters = (() => {
    try { return JSON.parse(sessionStorage.getItem(filterKey) || '{}') } catch { return {} }
  })()
  const [tasks, setTasks] = useState([])
  const [summary, setSummary] = useState({ total: 0, pending: 0, overdue: 0, completed: 0 })
  const [notifications, setNotifications] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [workers, setWorkers] = useState([])
  const [contractors, setContractors] = useState([])
  const [resources, setResources] = useState([])
  const [statusFilter, setStatusFilter] = useState(() => searchParams.get('status') || savedFilters.statusFilter || 'all')
  const [search, setSearch] = useState(() => savedFilters.search || '')
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState({ pages: 1, total: 0 })
  const [refreshKey, setRefreshKey] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionMode, setActionMode] = useState('')
  const [activeTask, setActiveTask] = useState(null)
  const [notificationBusy, setNotificationBusy] = useState('')

  useEffect(() => {
    const statusParam = searchParams.get('status')
    if (statusParam) {
      setStatusFilter(statusParam)
      setPage(1)
      const next = new URLSearchParams(searchParams)
      next.delete('status')
      setSearchParams(next, { replace: true })
    }
  }, [searchParams, setSearchParams])

  useEffect(() => {
    try {
      sessionStorage.setItem(filterKey, JSON.stringify({ statusFilter, search }))
    } catch {
      // Ignore storage errors
    }
  }, [filterKey, statusFilter, search])

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    const params = { page, limit: 10 }
    if (statusFilter !== 'all') params.status = statusFilter
    if (search.trim()) params.search = search.trim()
    Promise.all([
      api.get('/tasks', { params }),
      api.get('/tasks/notifications', { params: { limit: 15 } }),
    ])
      .then(([taskResponse, notificationResponse]) => {
        if (!active) return
        setTasks(taskResponse.data.tasks)
        setSummary(taskResponse.data.summary)
        setPagination(taskResponse.data.pagination)
        setNotifications(notificationResponse.data.notifications)
        setUnreadCount(notificationResponse.data.unreadCount)
      })
      .catch((requestError) => { if (active) setError(getApiError(requestError)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [statusFilter, search, page, refreshKey])

  useEffect(() => {
    if (user.role !== 'admin') return undefined
    let active = true
    Promise.all([
      api.get('/admin/resources/tree'),
      api.get('/admin/staff', { params: { role: 'contractor', status: 'active', limit: 100 } }),
    ])
      .then(([resourceResponse, contractorResponse]) => {
        if (!active) return
        setResources(resourceResponse.data.resources)
        setContractors(contractorResponse.data.staff)
      })
      .catch((requestError) => { if (active) toast.error(`Could not load assignment options: ${getApiError(requestError)}`) })
    return () => { active = false }
  }, [user.role])

  useEffect(() => {
    if (actionMode !== 'worker' || !activeTask) return undefined
    let active = true
    api.get('/tasks/eligible-workers', { params: { taskId: activeTask.id } })
      .then(({ data }) => { if (active) setWorkers(data.workers) })
      .catch((requestError) => { if (active) toast.error(`Could not load active workers: ${getApiError(requestError)}`) })
    return () => { active = false }
  }, [actionMode, activeTask, user.role])

  const resourcesById = new Map(resources.map((resource) => [resource._id, resource]))
  const filteredContractors = activeTask
    ? contractors.filter((contractor) => eligibleContractor(contractor, activeTask, resourcesById))
    : contractors

  function refresh() {
    setRefreshKey((key) => key + 1)
  }

  function changeFilter(update) {
    update()
    setPage(1)
  }

  function openAction(mode, task) {
    setActiveTask(task)
    setActionMode(mode)
  }

  async function markNotificationRead(notification) {
    setNotificationBusy(notification._id)
    try {
      await api.patch(`/tasks/notifications/${notification._id}/read`)
      setNotifications((current) => current.map((item) => item._id === notification._id ? { ...item, readAt: new Date().toISOString() } : item))
      setUnreadCount((count) => Math.max(0, count - 1))
    } catch (requestError) {
      toast.error(getApiError(requestError))
    } finally {
      setNotificationBusy('')
    }
  }

  const heading = user.role === 'admin' ? 'Cleaning task assignments'
    : user.role === 'supervisor' ? 'Supervisor verification and audit'
      : user.role === 'contractor' ? 'Contractor task board'
        : 'My cleaning tasks'

  if (user.role === 'worker') {
    return (
      <Suspense fallback={<div className="table-state" role="status">Loading your tasks…</div>}>
        <WorkerTasksView />
      </Suspense>
    )
  }

  return (
    <div className="cleaning-tasks-page">
      <div className="dashboard-welcome">
        <div><h1>{heading}</h1></div>
        {user.role === 'admin' && <div className="schedule-header-actions"><Link className="button button-outline" to="/app/schedules"><CalendarClock size={14} /> Manage schedules</Link></div>}
      </div>
      <div className="task-summary-row">
        <Card className="kpi-card">
          <div className="kpi-card-head">
            <span className="kpi-card-label">Assigned tasks</span>
            <span className="kpi-card-icon kpi-icon-blue"><CalendarClock size={17} strokeWidth={2.1} /></span>
          </div>
          <div className="kpi-card-body"><strong className="kpi-card-value">{summary.total}</strong></div>
        </Card>
        <Card className="kpi-card">
          <div className="kpi-card-head">
            <span className="kpi-card-label">Pending</span>
            <span className="kpi-card-icon kpi-icon-amber"><Clock3 size={17} strokeWidth={2.1} /></span>
          </div>
          <div className="kpi-card-body"><strong className="kpi-card-value">{summary.pending}</strong></div>
        </Card>
        <Card className="kpi-card">
          <div className="kpi-card-head">
            <span className="kpi-card-label">Overdue</span>
            <span className="kpi-card-icon kpi-icon-danger"><AlertTriangle size={17} strokeWidth={2.1} /></span>
          </div>
          <div className="kpi-card-body"><strong className={`kpi-card-value ${summary.overdue ? 'kpi-value-danger' : ''}`}>{summary.overdue}</strong></div>
        </Card>
        <Card className="kpi-card">
          <div className="kpi-card-head">
            <span className="kpi-card-label">Completed</span>
            <span className="kpi-card-icon kpi-icon-green"><CheckCircle2 size={17} strokeWidth={2.1} /></span>
          </div>
          <div className="kpi-card-body"><strong className="kpi-card-value">{summary.completed}</strong></div>
        </Card>
      </div>
      <NotificationsCard notifications={notifications} unreadCount={unreadCount} onRead={markNotificationRead} busyId={notificationBusy} />
      <Card className="cleaning-task-list-card">
        <div className="account-list-heading"><div><h2>Cleaning tasks</h2><p>{summary.total} tasks</p></div><Button variant="outline" size="sm" onClick={refresh} disabled={loading}>Refresh</Button></div>
        <div className="admin-filters task-filters">
          <label className="account-search"><input aria-label="Search tasks" value={search} onChange={(event) => changeFilter(() => setSearch(event.target.value))} placeholder="Search task or resource" /></label>
          <SelectField label="Filter by status" aria-label="Filter by status" value={statusFilter} onChange={(event) => changeFilter(() => setStatusFilter(event.target.value))}><option value="all">All tasks</option><option value="scheduled">Scheduled</option><option value="pending">Pending</option><option value="in-progress">In progress</option><option value="pending-verification">Awaiting verification</option><option value="re-clean-required">Re-clean required</option><option value="rejected">Rejected</option><option value="overdue">Overdue</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option></SelectField>
        </div>
        {error && <div className="auth-error admin-inline-error" role="alert">{error}<button type="button" onClick={refresh}>Retry</button></div>}
        {loading ? <div className="table-state" role="status">Loading cleaning tasks…</div> : tasks.length ? (
          <div className="cleaning-task-list">{tasks.map((task) => <TaskCard key={task.id} task={task} role={user.role} onAction={openAction} />)}</div>
        ) : <div className="task-list-empty"><CalendarClock size={23} /><b>No cleaning tasks found</b><span>{user.role === 'admin' ? 'Create a recurring schedule to generate campus cleaning tasks.' : 'New tasks will appear here when they are assigned to your account.'}</span>{user.role === 'admin' && <Link to="/app/schedules">Configure cleaning schedules <ArrowRight size={14} /></Link>}</div>}
        <div className="admin-pagination"><span>Showing {pagination.total ? (page - 1) * 10 + 1 : 0}–{Math.min(page * 10, pagination.total)} of {pagination.total}</span><div><Button variant="outline" size="sm" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={page <= 1 || loading}>Previous</Button><span>Page {page} of {Math.max(pagination.pages, 1)}</span><Button variant="outline" size="sm" onClick={() => setPage((value) => Math.min(pagination.pages, value + 1))} disabled={page >= pagination.pages || loading}>Next</Button></div></div>
      </Card>
      <TaskActionDialog
        open={['worker', 'contractor'].includes(actionMode)}
        onClose={() => setActionMode('')}
        mode={actionMode}
        task={activeTask}
        workers={workers}
        contractors={filteredContractors}
        onSaved={refresh}
      />
      {actionMode === 'worker-workflow' && <Suspense fallback={<div className="table-state" role="status">Loading task workflow…</div>}><WorkerTaskDialog
        open
        onClose={() => setActionMode('')}
        task={activeTask}
        onSaved={refresh}
      /></Suspense>}
      {actionMode === 'review' && <Suspense fallback={<div className="table-state" role="status">Loading cleaning evidence…</div>}><SubmissionReviewDialog
        open
        onClose={() => setActionMode('')}
        task={activeTask}
        role={user.role}
        onSaved={refresh}
      /></Suspense>}
    </div>
  )
}
