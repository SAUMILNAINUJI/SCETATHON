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

function MetricTile({ metric, value, hero = false }) {
  const Icon = metric.icon
  const content = (
    <Card className={`metric-card metric-${metric.tone} admin-metric-card card-fade-up ${hero ? 'stat-card-hero' : ''}`}>
      <div className="metric-top">
        <span className={`metric-icon metric-icon-${metric.tone} ${hero ? 'metric-icon-hero' : ''}`}><Icon size={18} /></span>
        {metric.href && <ArrowUpRight className="metric-link-icon" size={16} />}
      </div>
      <p className="metric-label">{metric.label}</p>
      <div className="metric-bottom"><strong><CountUp value={value} suffix={metric.suffix || ''} /></strong></div>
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
        <div className="dashboard-welcome"><div><span className="section-kicker">CAMPUS OVERVIEW</span><h1>Admin dashboard</h1></div></div>
        <div className="auth-error" role="alert">{error}</div>
        <Button variant="outline" onClick={refreshDashboard}>Try again</Button>
      </div>
    )
  }
  if (!dashboard) return null

  return (
    <div className="admin-dashboard">
      <PageHeaderBand
        kicker="Campus overview"
        title="Your campus, at a glance."
        description="Live operations and hygiene indicators from the campus database."
        action={<Button variant="outline" className="phb-cta-light" onClick={refreshDashboard} disabled={loading}><ArrowUpRight size={15} /> Refresh</Button>}
      />
      {error && <div className="auth-error" role="alert">{error}</div>}
      <div className="admin-metrics-grid">
        {metricDefinitions.map((metric, index) => <MetricTile key={metric.key} metric={metric} value={dashboard.metrics[metric.key]} hero={index === 0} />)}
      </div>
      <CampusHeatmap />
      <div className="admin-dashboard-panels">
        <Card className="admin-chart-card">
          <div className="panel-heading">
            <div><span className="panel-eyebrow">CLEANING PERFORMANCE</span><h2>Hygiene, day by day</h2></div>
            <span className="chart-period-label">Last 7 days</span>
          </div>
          <div className="chart-legend"><span className="legend-dot" /> Average hygiene score <span className="legend-caption">Recorded inspections</span></div>
          <div className="admin-performance-chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dashboard.cleaningPerformance} margin={{ top: 10, right: 7, left: -18, bottom: 0 }}>
                <defs><linearGradient id="adminHygieneFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#0d9b6b" stopOpacity={0.19} /><stop offset="100%" stopColor="#0d9b6b" stopOpacity={0.015} /></linearGradient></defs>
                <CartesianGrid stroke="#edf1ef" vertical={false} />
                <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#9aa5a0', fontSize: 11 }} dy={10} />
                <YAxis domain={[0, 100]} axisLine={false} tickLine={false} tick={{ fill: '#9aa5a0', fontSize: 10 }} />
                <Tooltip
                  contentStyle={{ border: '1px solid #e8efeb', borderRadius: 11, boxShadow: '0 8px 26px #153c2a12', fontSize: 11 }}
                  formatter={(value, name) => [value == null ? 'No record' : `${value}${name === 'averageScore' ? '%' : ''}`, name === 'averageScore' ? 'Hygiene score' : 'Completed tasks']}
                />
                <Area type="monotone" dataKey="averageScore" stroke="#07845c" strokeWidth={2.5} fill="url(#adminHygieneFill)" connectNulls activeDot={{ r: 4, strokeWidth: 0 }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="admin-chart-caption"><CheckCircle2 size={14} /> Score averages are calculated from recorded cleaning checks.</div>
        </Card>
        <Card className="recent-activity-card">
          <div className="panel-heading"><div><span className="panel-eyebrow">CAMPUS UPDATES</span><h2>Recent activity</h2></div></div>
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
            )) : <p className="activity-empty">Campus changes will appear here as resources and staff are managed.</p>}
          </div>
          <div className="activity-links">
            <Link to="/app/resources">Manage resources <ArrowRight size={14} /></Link>
            <Link to="/app/staff">Manage staff <ArrowRight size={14} /></Link>
          </div>
        </Card>
      </div>
      <div className="admin-dashboard-footnote">All counts and chart values are sourced from the campus database.</div>
      <TaskOverview role="admin" />
    </div>
  )
}
