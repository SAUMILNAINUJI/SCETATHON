import { useEffect, useState } from 'react'
import { ArrowRight, BellRing, ClipboardList } from 'lucide-react'
import { Link } from 'react-router-dom'
import Badge from '../ui/Badge.jsx'
import Card from '../ui/Card.jsx'
import { api, getApiError } from '../../lib/api.js'

const statusLabel = {
  open: 'Open',
  assigned: 'Assigned',
  'in-progress': 'In progress',
  resolved: 'Resolved',
  closed: 'Closed',
}

export default function ComplaintOverview({ role }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([
      api.get('/complaints', { params: { limit: 4 } }),
      api.get('/complaints/notifications', { params: { limit: 4 } }),
    ])
      .then(([complaints, notifications]) => {
        if (active) setData({
          ...complaints.data,
          notifications: notifications.data.notifications,
          unreadCount: notifications.data.unreadCount,
        })
      })
      .catch((requestError) => { if (active) setError(getApiError(requestError)) })
    return () => { active = false }
  }, [])

  return (
    <Card className="complaint-overview-card">
      <div className="panel-heading">
        <div><span className="panel-eyebrow">CAMPUS HYGIENE REPORTS</span><h2>{['student', 'faculty'].includes(role) ? 'Your complaints' : 'Complaint monitoring'}</h2></div>
        <Link to="/app/complaints" className="task-overview-link">Open complaint centre <ArrowRight size={14} /></Link>
      </div>
      {error && <div className="auth-error task-overview-error" role="alert">{error}</div>}
      {data && <>
        <div className="complaint-overview-stats">
          <span><b>{data.summary.open}</b><small>Open</small></span>
          <span><b>{data.summary.assigned}</b><small>Assigned</small></span>
          <span><b>{data.summary.inProgress}</b><small>In progress</small></span>
          <span><b>{data.summary.resolved}</b><small>Resolved</small></span>
          <span className={data.summary.overdue ? 'task-stat-overdue' : ''}><b>{data.summary.overdue}</b><small>Overdue</small></span>
        </div>
        <div className="complaint-overview-columns">
          <section>
            <h3><ClipboardList size={14} /> Recent reports</h3>
            {data.complaints.length ? <div className="task-overview-list">
              {data.complaints.slice(0, 4).map((complaint) => <div key={complaint._id}>
                <span>{complaint.title}</span><Badge tone={complaint.isOverdue ? 'warning' : complaint.status === 'resolved' || complaint.status === 'closed' ? 'success' : 'teal'}>{complaint.isOverdue ? 'Overdue' : statusLabel[complaint.status]}</Badge>
              </div>)}
            </div> : <p className="task-overview-empty">{['student', 'faculty'].includes(role) ? 'Your submitted complaints will appear here.' : 'Campus complaint reports will appear here.'}</p>}
          </section>
          <section>
            <h3><BellRing size={14} /> Complaint updates <Badge tone={data.unreadCount ? 'warning' : 'neutral'}>{data.unreadCount} unread</Badge></h3>
            {data.notifications.length ? <div className="task-overview-list">
              {data.notifications.slice(0, 3).map((notification) => <div key={notification._id}><span>{notification.message}</span><small>{new Date(notification.createdAt).toLocaleDateString()}</small></div>)}
            </div> : <p className="task-overview-empty">New status updates and escalations will appear here.</p>}
          </section>
        </div>
      </>}
      {!data && !error && <div className="table-state" role="status">Loading complaint updates…</div>}
    </Card>
  )
}
