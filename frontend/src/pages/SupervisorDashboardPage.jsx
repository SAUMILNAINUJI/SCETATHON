import { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Building2,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Clock3,
  Eye,
  Flame,
  Map as MapIcon,
  RefreshCw,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import Badge from '../components/ui/Badge.jsx'
import Card from '../components/ui/Card.jsx'
import { api } from '../lib/api.js'

function getGreeting() {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

function statusBadgeTone(complaint) {
  if (complaint.approvalStatus === 'rejected') return 'danger'
  if (complaint.isOverdue) return 'warning'
  if (complaint.status === 'resolved' || complaint.status === 'closed') return 'success'
  if (complaint.status === 'in-progress') return 'teal'
  return 'neutral'
}

export default function SupervisorDashboardPage({ user }) {
  const navigate = useNavigate()
  const [summary, setSummary] = useState({ total: 0, open: 0, assigned: 0, inProgress: 0, resolved: 0, closed: 0, overdue: 0 })
  const [recentComplaints, setRecentComplaints] = useState([])
  const [pendingVerifyCount, setPendingVerifyCount] = useState(0)
  const [blocks, setBlocks] = useState([])
  const [loading, setLoading] = useState(true)

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    const [complaintsRes, verifyRes, analyticsRes] = await Promise.allSettled([
      api.get('/complaints', { params: { view: 'active', limit: 6, sort: 'newest' } }),
      api.get('/tasks', { params: { status: 'pending-verification', limit: 1 } }),
      api.get('/analytics'),
    ])

    if (complaintsRes.status === 'fulfilled') {
      setSummary(complaintsRes.value.data?.summary || {})
      setRecentComplaints(complaintsRes.value.data?.complaints || [])
    }
    if (verifyRes.status === 'fulfilled') {
      setPendingVerifyCount(verifyRes.value.data?.pagination?.total ?? verifyRes.value.data?.tasks?.length ?? 0)
    }
    if (analyticsRes.status === 'fulfilled') {
      const heatmap = analyticsRes.value.data?.analytics?.heatmap || []
      setBlocks(heatmap.filter((item) => item.type === 'block'))
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    loadDashboard()
  }, [loadDashboard])

  const firstName = (user?.fullName || 'Supervisor').trim().split(/\s+/)[0]
  const todayLabel = new Date().toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
  const resolvedCount = (summary.resolved || 0) + (summary.closed || 0)

  return (
    <div className="sup-dash">
      {/* Executive Emerald Hero Banner */}
      <section className="sup-hero">
        <div className="sup-hero-copy">
          <div className="sup-hero-meta">
            <span className="sup-hero-chip">SUPERVISOR</span>
            <span className="sup-hero-date">
              {blocks.length > 0 ? `${blocks.length} Assigned Block${blocks.length === 1 ? '' : 's'} · ` : ''}
              {todayLabel}
            </span>
          </div>
          <h1>{getGreeting()}, {firstName}!</h1>
        </div>
        <div className="sup-hero-actions">
          <button
            type="button"
            className="sup-hero-cta sup-hero-cta-primary"
            onClick={() => navigate('/app/complaints')}
          >
            <ClipboardCheck size={16} /> Complaint catalogue
          </button>
          <button
            type="button"
            className="sup-hero-cta sup-hero-cta-ghost"
            onClick={() => navigate('/app/tasks?status=pending-verification')}
          >
            <CheckCircle2 size={16} /> Verify work{pendingVerifyCount > 0 ? ` (${pendingVerifyCount})` : ''}
          </button>
        </div>
      </section>

      {/* 4 Live KPI Cards */}
      <div className="sup-kpi-grid">
        <Link to="/app/complaints?status=open" className="metric-link">
          <Card className="sup-kpi-card">
            <div className="sup-kpi-top">
              <span>Open Complaints</span>
              <span className="sup-kpi-icon skpi-blue"><ClipboardList size={16} /></span>
            </div>
            <strong>{loading ? '—' : summary.open || 0}</strong>
            <div className="sup-kpi-foot">
              <small>Awaiting triage</small>
              <span className="sup-kpi-view">View ↗</span>
            </div>
          </Card>
        </Link>

        <Link to="/app/complaints?status=overdue" className="metric-link">
          <Card className="sup-kpi-card">
            <div className="sup-kpi-top">
              <span>Overdue SLA</span>
              <span className="sup-kpi-icon skpi-red"><AlertTriangle size={16} /></span>
            </div>
            <strong className={summary.overdue > 0 ? 'sup-val-danger' : ''}>{loading ? '—' : summary.overdue || 0}</strong>
            <div className="sup-kpi-foot">
              <small>Past target deadline</small>
              <span className="sup-kpi-view">View ↗</span>
            </div>
          </Card>
        </Link>

        <Link to="/app/tasks?status=pending-verification" className="metric-link">
          <Card className="sup-kpi-card">
            <div className="sup-kpi-top">
              <span>Pending Verification</span>
              <span className="sup-kpi-icon skpi-amber"><Clock3 size={16} /></span>
            </div>
            <strong className={pendingVerifyCount > 0 ? 'skpi-val-amber' : ''}>{loading ? '—' : pendingVerifyCount}</strong>
            <div className="sup-kpi-foot">
              <small>Worker photos queued</small>
              <span className="sup-kpi-view">View ↗</span>
            </div>
          </Card>
        </Link>

        <Link to="/app/complaints?status=resolved" className="metric-link">
          <Card className="sup-kpi-card">
            <div className="sup-kpi-top">
              <span>Resolved</span>
              <span className="sup-kpi-icon skpi-emerald"><CheckCircle2 size={16} /></span>
            </div>
            <strong className="skpi-val-green">{loading ? '—' : resolvedCount}</strong>
            <div className="sup-kpi-foot">
              <small>Verified cleanups</small>
              <span className="sup-kpi-view">View ↗</span>
            </div>
          </Card>
        </Link>
      </div>

      {/* Main 2-Column Workspace Grid */}
      <div className="sup-main-grid">
        {/* Recent Active Complaints */}
        <Card className="sup-panel">
          <div className="sup-panel-head">
            <div>
              <h2>Active Complaints</h2>
              <small>Latest reports in your assigned campus blocks</small>
            </div>
            <div className="sup-panel-actions">
              <button
                type="button"
                className="stud-refresh-btn"
                aria-label="Refresh supervisor dashboard"
                disabled={loading}
                onClick={loadDashboard}
              >
                <RefreshCw size={14} className={loading ? 'analytics-spin' : ''} />
              </button>
              <Link to="/app/complaints" className="task-overview-link">
                Catalogue <ArrowRight size={14} />
              </Link>
            </div>
          </div>

          {loading && !recentComplaints.length ? (
            <div className="table-state" role="status">Loading active complaints…</div>
          ) : recentComplaints.length > 0 ? (
            <div className="sup-complaint-list">
              {recentComplaints.map((complaint) => {
                const canInspect = complaint.approvalStatus === 'approved' || Boolean(complaint.assignedContractor)
                return (
                  <div key={complaint._id} className="sup-complaint-row">
                    <div className="sup-cr-body">
                      <div className="sup-cr-top">
                        <span className="sup-cr-id">{complaint._id.slice(-6).toUpperCase()}</span>
                        <Badge tone={statusBadgeTone(complaint)} dot>
                          {complaint.isOverdue ? 'Overdue' : complaint.status.replaceAll('-', ' ')}
                        </Badge>
                        {complaint.endorsementCount > 0 && (
                          <span className="sup-cr-count">+{complaint.endorsementCount}</span>
                        )}
                      </div>
                      <b>{complaint.title}</b>
                      <small>{complaint.resource?.name || 'Campus resource'} · {new Date(complaint.createdAt).toLocaleDateString()}</small>
                    </div>
                    <div className="sup-cr-actions">
                      <Link to="/app/complaints" className="button button-outline button-sm">
                        <Eye size={13} /> View
                      </Link>
                      {canInspect && (
                        <Link to={`/app/complaints/${complaint._id}/inspect`} className="button button-primary button-sm">
                          Inspect
                        </Link>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="sup-empty">
              <CheckCircle2 size={22} />
              <span>All clear! No active complaints require attention right now.</span>
            </div>
          )}
        </Card>

        {/* Assigned Blocks Status */}
        <Card className="sup-panel">
          <div className="sup-panel-head">
            <div>
              <h2>Assigned Blocks</h2>
              <small>Live complaint load by block</small>
            </div>
            <Link to="/app/heatmap" className="task-overview-link">
              Heatmap <ArrowRight size={14} />
            </Link>
          </div>

          {blocks.length > 0 ? (
            <div className="sup-blocks-list">
              {blocks.slice(0, 6).map((block) => {
                const count = block.openComplaints ?? block.complaintCount ?? 0
                const level = block.complaintLevel || (count >= 3 ? 'high' : count >= 1 ? 'medium' : 'low')
                return (
                  <Link to="/app/heatmap" key={block.id || block.name} className={`sup-block-row sup-lvl-${level}`}>
                    <span className="sup-block-icon"><Building2 size={16} /></span>
                    <div className="sup-block-info">
                      <b>{block.name}</b>
                      <small>{block.resourceCount ?? block.resources?.length ?? 0} resources</small>
                    </div>
                    <span className={`sup-block-pill sup-pill-${level}`}>
                      <Flame size={12} /> {count} open
                    </span>
                  </Link>
                )
              })}
            </div>
          ) : (
            <div className="sup-empty">
              <MapIcon size={22} />
              <span>No assigned block metrics available yet.</span>
            </div>
          )}
        </Card>
      </div>

      {/* 3 Quick Action Cards */}
      <div className="sup-shortcuts-grid">
        <Link to="/app/complaints" className="stud-shortcut-card">
          <span className="stud-shortcut-icon skpi-green"><ClipboardCheck size={19} /></span>
          <div>
            <b>Complaint catalogue</b>
            <small>Approve, reject, assign &amp; schedule slots</small>
          </div>
          <ChevronRight size={17} />
        </Link>
        <Link to="/app/tasks?status=pending-verification" className="stud-shortcut-card">
          <span className="stud-shortcut-icon skpi-amber"><CheckCircle2 size={19} /></span>
          <div>
            <b>Verify cleaning work</b>
            <small>Review worker before/after evidence</small>
          </div>
          <ChevronRight size={17} />
        </Link>
        <Link to="/app/analytics" className="stud-shortcut-card">
          <span className="stud-shortcut-icon skpi-blue"><BarChart3 size={19} /></span>
          <div>
            <b>Reports &amp; analytics</b>
            <small>Track block scores &amp; export reports</small>
          </div>
          <ChevronRight size={17} />
        </Link>
      </div>
    </div>
  )
}
