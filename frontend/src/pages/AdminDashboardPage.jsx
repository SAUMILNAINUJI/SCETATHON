import { useEffect, useState } from 'react'
import {
  AlertCircle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  Droplets,
  HardHat,
  Users,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Link } from 'react-router-dom'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import CountUp from '../components/ui/CountUp.jsx'
import PageHeaderBand from '../components/ui/PageHeaderBand.jsx'
import { api, getApiError } from '../lib/api.js'
import TaskOverview from '../components/tasks/TaskOverview.jsx'
import CampusHeatmap from '../components/analytics/CampusHeatmap.jsx'

const metricDefinitions = [
  { key: 'totalResources', label: 'Campus resources', icon: Building2, tone: 'green', href: '/app/resources' },
  { key: 'registeredWorkers', label: 'Registered workers', icon: HardHat, tone: 'teal', href: '/app/staff' },
  { key: 'activeContractors', label: 'Active contractors', icon: Users, tone: 'blue', href: '/app/staff' },
  { key: 'todayScheduledTasks', label: "Today's scheduled tasks", icon: ClipboardCheck, tone: 'green' },
  { key: 'completedTasks', label: 'Completed tasks', icon: CheckCircle2, tone: 'teal' },
  { key: 'pendingTasks', label: 'Pending tasks', icon: Clock3, tone: 'blue' },
  { key: 'overdueTasks', label: 'Overdue tasks', icon: ArrowDownRight, tone: 'warning' },
  { key: 'openComplaints', label: 'Open complaints', icon: AlertCircle, tone: 'warning', href: '/app/complaints' },
  { key: 'averageHygieneScore', label: 'Average hygiene score', icon: Droplets, tone: 'teal', suffix: '%' },
]

function activityVerb(action) {
  const verbs = {
    'resource-created': 'added a campus resource',
    'resource-updated': 'updated a campus resource',
    'resource-deleted': 'removed a campus resource',
    'staff-created': 'added a staff account',
    'staff-updated': 'updated a staff account',
    'staff-approved': 'approved a staff account',
    'staff-rejected': 'rejected a staff request',
    'account-active': 'activated an account',
    'account-suspended': 'suspended an account',
    'demo-campus-ready': 'prepared the development demo',
  }
  return verbs[action] || 'made an account update'
}

function MetricTile({ metric, value }) {
  const Icon = metric.icon
  const content = (
    <Card className={`kpi-card kpi-tone-${metric.tone} ${metric.href ? 'kpi-card-linkable' : ''}`}>
      <div className="kpi-card-head">
        <span className="kpi-card-label">{metric.label}</span>
        <span className={`kpi-card-icon kpi-icon-${metric.tone}`}><Icon size={18} strokeWidth={2.1} /></span>
      </div>
      <div className="kpi-card-body">
        <strong className="kpi-card-value"><CountUp value={value} suffix={metric.suffix || ''} /></strong>
        {metric.href && (
          <span className="kpi-card-cta">
            View <ArrowUpRight size={13} />
          </span>
        )}
      </div>
    </Card>
  )

  return metric.href ? <Link className="metric-link" to={metric.href}>{content}</Link> : content
}

export default function AdminDashboardPage() {
  const [dashboard, setDashboard] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    api.get('/admin/dashboard')
      .then(({ data }) => {
        if (active) setDashboard(data)
      })
      .catch((requestError) => {
        if (active) setError(getApiError(requestError))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [reloadKey])

  function refreshDashboard() {
    setReloadKey((key) => key + 1)
  }

  if (loading && !dashboard) return <div className="table-state" role="status">Loading campus overview…</div>
  if (error && !dashboard) {
    return (
      <div className="admin-dashboard">
        <div className="dashboard-welcome"><div><h1>Admin Dashboard</h1></div></div>
        <div className="auth-error" role="alert">{error}</div>
        <Button variant="outline" onClick={refreshDashboard}>Try again</Button>
      </div>
    )
  }
  if (!dashboard) return null

  return (
    <div className="admin-dashboard">
      <PageHeaderBand
        title="Admin Dashboard"
        action={<Button variant="outline" className="phb-cta-light" onClick={refreshDashboard} disabled={loading}><ArrowUpRight size={15} /> Refresh</Button>}
      />
      {error && <div className="auth-error" role="alert">{error}</div>}
      <div className="admin-metrics-grid">
        {metricDefinitions.map((metric) => <MetricTile key={metric.key} metric={metric} value={dashboard.metrics[metric.key]} />)}
      </div>
      <CampusHeatmap />
      <div className="admin-dashboard-panels">
        <Card className="admin-chart-card">
          <div className="panel-heading">
            <div><h2>Hygiene trend</h2></div>
            <span className="chart-period-label">Last 7 days</span>
          </div>
          <div className="chart-legend"><span className="legend-dot" /> Average hygiene score</div>
          <div className="admin-performance-chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dashboard.cleaningPerformance} margin={{ top: 10, right: 7, left: -18, bottom: 0 }}>
                <defs><linearGradient id="adminHygieneFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#0A6655" stopOpacity={0.14} /><stop offset="100%" stopColor="#0A6655" stopOpacity={0.01} /></linearGradient></defs>
                <CartesianGrid stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#64748B', fontSize: 11.5 }} dy={10} />
                <YAxis domain={[0, 100]} axisLine={false} tickLine={false} tick={{ fill: '#64748B', fontSize: 11 }} />
                <Tooltip
                  contentStyle={{ border: '1px solid #E2E8F0', borderRadius: 8, boxShadow: '0 4px 12px rgba(15,23,42,0.08)', fontSize: 12 }}
                  formatter={(value, name) => [value == null ? 'No record' : `${value}${name === 'averageScore' ? '%' : ''}`, name === 'averageScore' ? 'Hygiene score' : 'Completed tasks']}
                />
                <Area type="monotone" dataKey="averageScore" stroke="#0A6655" strokeWidth={2} fill="url(#adminHygieneFill)" connectNulls activeDot={{ r: 4, strokeWidth: 0 }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="recent-activity-card">
          <div className="panel-heading"><div><h2>Recent activity</h2></div></div>
          <div className="activity-feed">
            {dashboard.recentActivities.length ? dashboard.recentActivities.map((activity) => (
              <article className="activity-item" key={activity._id}>
                <span className={`activity-mark activity-${activity.targetType}`}><CheckCircle2 size={14} /></span>
                <div className="activity-copy">
                  <p><b>{activity.actor?.fullName || 'Campus team'}</b> {activityVerb(activity.action)}</p>
                  <span>{activity.description}</span>
                  <time dateTime={activity.createdAt}>{new Date(activity.createdAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</time>
                </div>
              </article>
            )) : <p className="activity-empty">No recent activity.</p>}
          </div>
          <div className="activity-links">
            <Link to="/app/resources">Manage resources <ArrowRight size={14} /></Link>
            <Link to="/app/staff">Manage staff <ArrowRight size={14} /></Link>
          </div>
        </Card>
      </div>
      <TaskOverview role="admin" />
    </div>
  )
}
