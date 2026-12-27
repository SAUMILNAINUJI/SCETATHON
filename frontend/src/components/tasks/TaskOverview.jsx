import { useEffect, useState } from 'react'
import { ArrowRight, Bell, History, MapPin, ShieldCheck, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import Badge from '../ui/Badge.jsx'
import Card from '../ui/Card.jsx'
import { api, getApiError } from '../../lib/api.js'

const summaryLabels = {
  admin: 'Campus task overview',
  supervisor: 'Supervisor verification',
  contractor: 'Contractor assignments',
  worker: 'My cleaning assignments',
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
const workspaceCopy = {
  admin: 'Review scheduled tasks, priorities, and contractor assignments.',
  supervisor: 'Verify worker submissions, review open complaints, and follow the campus audit trail.',
  contractor: 'Assign your company’s open cleaning tasks to your active workers.',
  worker: 'Review your assigned cleaning work and submit completed hygiene checks.',
}

export default function TaskOverview({ role }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const requests = [
      api.get('/tasks', { params: { limit: 4 } }),
      api.get('/tasks/notifications', { params: { limit: 4 } }),
      ['worker', 'contractor', 'supervisor'].includes(role) ? api.get('/tasks/dashboard') : Promise.resolve(null),
    ]
    Promise.all(requests)
      .then(([taskResponse, notificationResponse, dashboardResponse]) => {
        if (!active) return
        setData({
          ...taskResponse.data,
          notifications: notificationResponse.data.notifications,
          unreadCount: notificationResponse.data.unreadCount,
          dashboard: dashboardResponse?.data.dashboard,
        })
      })
      .catch((requestError) => { if (active) setError(getApiError(requestError)) })
    return () => { active = false }
  }, [role])

  const dashboard = data?.dashboard
  const workerSummary = dashboard?.summary
  const contractorSummary = dashboard?.summary

  return (
    <Card className="task-overview-card">
      <div className="panel-heading"><div><span className="panel-eyebrow">CLEANING OPERATIONS</span><h2>{summaryLabels[role]}</h2></div><Link to="/app/tasks" className="task-overview-link">Open task board <ArrowRight size={14} /></Link></div>
      {error && <div className="auth-error task-overview-error" role="alert">{error}</div>}
      {data && role === 'worker' && <>
        <div className="task-overview-stats">
          <span><b>{workerSummary.todayAssigned}</b><small>Today's assigned tasks</small></span>
          <span><b>{workerSummary.pendingCleaning}</b><small>Pending cleaning</small></span>
          <span><b>{workerSummary.completedCleaning}</b><small>Completed cleaning</small></span>
          <span className={workerSummary.overdueTasks ? 'task-stat-overdue' : ''}><b>{workerSummary.overdueTasks}</b><small>Overdue tasks</small></span>
        </div>
        <div className="task-overview-columns">
          <section><h3><History size={13} /> Recent cleaning history</h3>{dashboard.recentHistory.length
            ? <div className="task-overview-list">{dashboard.recentHistory.slice(0, 4).map((item) => <div key={item._id}><span>{item.resource?.name || item.task?.title || 'Cleaning task'} · {new Date(item.submittedAt).toLocaleDateString()}</span><Badge tone={item.status === 'verified' ? 'success' : item.status === 're-clean-requested' ? 'warning' : 'teal'}>{item.status.replaceAll('-', ' ')}</Badge></div>)}</div>
            : <p className="task-overview-empty">Submitted cleaning and verification history will appear here.</p>}</section>
          <section><h3><Bell size={13} /> Notifications <Badge tone={data.unreadCount ? 'warning' : 'neutral'}>{data.unreadCount} unread</Badge></h3>{data.notifications.length
            ? <div className="task-overview-list">{data.notifications.slice(0, 3).map((item) => <div key={item._id}><span>{item.message}</span><small>{new Date(item.createdAt).toLocaleDateString()}</small></div>)}</div>
            : <p className="task-overview-empty">No recent assignment or verification notifications.</p>}</section>
        </div>
      </>}
      {data && role === 'contractor' && <>
        <div className="task-overview-stats contractor-dashboard-stats">
          <span><b>{contractorSummary.totalWorkers}</b><small>Total workers</small></span>
          <span><b>{contractorSummary.activeTasks}</b><small>Active tasks</small></span>
          <span><b>{contractorSummary.completedTasks}</b><small>Completed</small></span>
          <span><b>{contractorSummary.pendingVerification}</b><small>Pending verification</small></span>
          <span className={contractorSummary.overdueTasks ? 'task-stat-overdue' : ''}><b>{contractorSummary.overdueTasks}</b><small>Overdue tasks</small></span>
          <span><b>{contractorSummary.averageHygieneScore == null ? '—' : `${contractorSummary.averageHygieneScore}%`}</b><small>Team hygiene score</small></span>
        </div>
        <section className="contractor-area-list"><h3><MapPin size={13} /> Assigned campus areas</h3><div>{dashboard.assignedAreas.length
          ? dashboard.assignedAreas.map((area) => <Badge key={area._id} tone="teal">{area.name} · {area.resourceId}</Badge>)
          : <p className="task-overview-empty">No campus areas are assigned. Contact an administrator.</p>}</div></section>
        <section className="contractor-team-list"><h3><Users size={13} /> Your team <small>{contractorSummary.activeWorkers} active · {contractorSummary.verifiedCleanings} verified cleanings</small></h3>
          {dashboard.workers.length ? <div className="contractor-team-table"><div className="contractor-team-row contractor-team-heading"><span>Worker</span><span>Tasks</span><span>Hygiene</span><span>Re-cleans</span></div>
            {dashboard.workers.map((worker) => <div className="contractor-team-row" key={worker._id}><span><b>{worker.fullName}</b><small>{worker.employeeId || worker.email} · {worker.status}</small></span><span>{worker.completedTasks}/{worker.taskCount}</span><span>{worker.averageHygieneScore == null ? '—' : `${worker.averageHygieneScore}%`}</span><span>{worker.reCleanRequests}</span></div>)}
          </div> : <p className="task-overview-empty">Workers assigned by an administrator will appear here.</p>}
        </section>
        <div className="contractor-performance-note"><ShieldCheck size={14} /> Performance uses supervisor-verified cleanings and team hygiene scores.</div>
      </>}
      {data && role === 'supervisor' && <>
        <div className="task-overview-stats supervisor-dashboard-stats">
          <span><b>{dashboard.summary.pendingVerification}</b><small>Pending verification</small></span>
          <span><b>{dashboard.summary.completedTasks}</b><small>Completed tasks</small></span>
          <span><b>{dashboard.summary.rejectedTasks}</b><small>Rejected submissions</small></span>
          <span><b>{dashboard.summary.openComplaints}</b><small>Open complaints</small></span>
          <span className={dashboard.summary.overdueComplaints ? 'task-stat-overdue' : ''}><b>{dashboard.summary.overdueComplaints}</b><small>Overdue complaints</small></span>
        </div>
        <section className="contractor-area-list"><h3><MapPin size={13} /> Assigned cleaning areas</h3><div>{dashboard.assignedAreas.length
          ? dashboard.assignedAreas.map((area) => <Badge key={area._id} tone="teal">{area.name} · {area.resourceId}</Badge>)
          : <Badge tone="neutral">Campus-wide supervision</Badge>}</div></section>
        <section className="contractor-team-list"><h3><Users size={13} /> Worker performance</h3>
          {dashboard.workerPerformance.length ? <div className="contractor-team-table"><div className="contractor-team-row contractor-team-heading"><span>Worker</span><span>Tasks</span><span>Hygiene</span><span>Re-cleans / rejects</span></div>
            {dashboard.workerPerformance.slice(0, 8).map((worker) => <div className="contractor-team-row" key={worker._id}><span><b>{worker.fullName}</b><small>{worker.employeeId || worker.email}</small></span><span>{worker.completedTasks}/{worker.taskCount}</span><span>{worker.averageHygieneScore == null ? '—' : `${worker.averageHygieneScore}%`}</span><span>{worker.rejectionsAndRecleans}</span></div>)}
          </div> : <p className="task-overview-empty">Worker performance will appear after assigned cleaning activity.</p>}
        </section>
        <section className="contractor-team-list"><h3><History size={13} /> Recent audit events</h3>
          {dashboard.recentAudit.length ? <div className="task-overview-list supervisor-audit-list">{dashboard.recentAudit.slice(0, 6).map((event) => <div key={event._id}><span><b>{event.action.replaceAll('-', ' ')}</b><small>{event.details?.message || event.resource?.name || event.task?.title || event.complaint?.title || 'Campus operation'}</small></span><small>{event.actor?.fullName || 'System'} · {new Date(event.occurredAt).toLocaleString()}</small></div>)}</div>
            : <p className="task-overview-empty">Task and complaint actions will appear in the audit history.</p>}
        </section>
      </>}
      {data && role === 'admin' && <>
        <div className="task-overview-stats">
          <span><b>{data.summary.pending}</b><small>Upcoming / pending</small></span>
          <span className={data.summary.overdue ? 'task-stat-overdue' : ''}><b>{data.summary.overdue}</b><small>Overdue</small></span>
          <span><b>{data.summary.completed}</b><small>Completed</small></span>
          <span><b>{data.unreadCount}</b><small>Unread alerts</small></span>
        </div>
        {data.tasks.length ? <div className="task-overview-list">{data.tasks.slice(0, 3).map((task) => <div key={task.id}><span>{task.resource?.name || task.title}</span><Badge tone={task.isOverdue ? 'warning' : task.status === 'completed' ? 'success' : 'teal'}>{task.isOverdue ? 'Overdue' : statusNames[task.status]}</Badge></div>)}</div> : <p className="task-overview-empty">{workspaceCopy[role]}</p>}
      </>}
      {!data && !error && <div className="table-state" role="status">Loading assigned cleaning tasks…</div>}
    </Card>
  )
}
