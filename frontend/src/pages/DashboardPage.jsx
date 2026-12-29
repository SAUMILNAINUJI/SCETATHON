import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  BarChart3,
  Building2,
  CalendarClock,
  Camera,
  Check,
  ChevronRight,
  ClipboardCheck,
  Flame,
  Home,
  KeyRound,
  Leaf,
  LogOut,
  Map as MapIcon,
  Menu,
  Newspaper,
  Search,
  Shield,
  ShieldCheck,
  Bell,
  Award,
  CheckCircle2,
  Clock3,
  FileText,
  TrendingUp,
  ClipboardList,
  Users,
  UserRound,
  X,
} from 'lucide-react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import Brand from '../components/Brand.jsx'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import PageHeaderBand from '../components/ui/PageHeaderBand.jsx'
import SelectField from '../components/ui/SelectField.jsx'
import TextField from '../components/ui/TextField.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { api, getApiError } from '../lib/api.js'
import {
  COMPLAINT_CATEGORY_ITEMS,
  COMPLAINT_STATUS_NAMES,
  COMPLAINT_STATUS_STEPS,
} from '../lib/complaintCategories.js'
import AdminResourcesPage from './AdminResourcesPage.jsx'
import AdminStaffPage from './AdminStaffPage.jsx'
import AdminSchedulesPage from './AdminSchedulesPage.jsx'
import TaskOverview from '../components/tasks/TaskOverview.jsx'
import ComplaintOverview from '../components/complaints/ComplaintOverview.jsx'
import QuickAccessBar from '../components/layout/QuickAccessBar.jsx'
import OfflineBanner from '../components/layout/OfflineBanner.jsx'
import Modal from '../components/ui/Modal.jsx'
import { getUserQueue } from '../lib/offlineDb.js'

const CleaningTasksPage = lazy(() => import('./CleaningTasksPage.jsx'))
const ComplaintsPage = lazy(() => import('./ComplaintsPage.jsx'))
const AnalyticsPage = lazy(() => import('./AnalyticsPage.jsx'))
const HeatmapPage = lazy(() => import('./HeatmapPage.jsx'))
const ComplaintInspectPage = lazy(() => import('./ComplaintInspectPage.jsx'))
const ContractorAssignWorkPage = lazy(() => import('./ContractorAssignWorkPage.jsx'))
const AssignedTaskWorkspacePage = lazy(() => import('./AssignedTaskWorkspacePage.jsx'))
const WorkerDashboardPage = lazy(() => import('./WorkerDashboardPage.jsx'))
const PostsPage = lazy(() => import('./PostsPage.jsx'))
const StudentComplaintDetailPage = lazy(() => import('./StudentComplaintDetailPage.jsx'))
const SupervisorDashboardPage = lazy(() => import('./SupervisorDashboardPage.jsx'))
const AdminDashboardPage = lazy(() => import('./AdminDashboardPage.jsx'))
const WorkerTasksView = lazy(() => import('../components/tasks/WorkerTasksView.jsx'))

const roleDetails = {
  admin: {
    label: 'Administrator',
    workspace: 'Administration',
    title: 'Admin Dashboard',
    icon: ShieldCheck,
  },
  supervisor: {
    label: 'Supervisor',
    workspace: 'Supervisor',
    title: 'Supervisor Dashboard',
    icon: ClipboardCheck,
  },
  contractor: {
    label: 'Contractor',
    workspace: 'Contractor',
    title: 'Contractor Dashboard',
    icon: Building2,
  },
  worker: {
    label: 'Worker',
    workspace: 'Worker',
    title: 'Worker Dashboard',
    icon: Leaf,
  },
  student: {
    label: 'Student',
    workspace: 'Student',
    title: 'Student Home',
    icon: Users,
  },
  faculty: {
    label: 'Faculty',
    workspace: 'Faculty',
    title: 'Faculty Home',
    icon: BadgeCheck,
  },
}

const roleNavLabel = {
  admin: 'Admin overview',
  supervisor: 'Supervisor home',
  contractor: 'Contractor home',
  worker: 'Worker home',
  student: 'Student home',
  faculty: 'Faculty home',
}

const roleBadgeTone = {
  admin: 'success',
  supervisor: 'teal',
  contractor: 'warning',
  worker: 'neutral',
  student: 'teal',
  faculty: 'success',
}

function Sidebar({ user, activePath, open, onClose, onLogout }) {
  const { t } = useTranslation()
  const details = roleDetails[user.role]
  const navigation = user.role === 'worker'
    ? [
        { to: '/app', label: 'Dashboard', icon: Home, end: true },
        { to: '/app/assign-work', label: 'Assign work', icon: ClipboardList },
        { to: '/app/profile', label: 'Profile', icon: UserRound },
      ]
    : [
    { to: '/app', label: t(`nav.${user.role === 'admin' ? 'adminOverview' : `${user.role}Home`}`), icon: details.icon, end: true },
    ...(user.role === 'admin' ? [
      { to: '/app/resources', label: t('nav.campusResources'), icon: Building2 },
      { to: '/app/tasks', label: t('nav.cleaningTasks'), icon: ClipboardList },
      { to: '/app/analytics', label: t('nav.reportsAnalytics'), icon: BarChart3 },
      { to: '/app/heatmap', label: t('nav.heatmap'), icon: MapIcon },
      { to: '/app/schedules', label: t('nav.cleaningSchedules'), icon: CalendarClock },
      { to: '/app/staff', label: t('nav.staffManagement'), icon: ClipboardList },
      { to: '/app/accounts', label: t('nav.accountManagement'), icon: Users },
      { to: '/app/complaints', label: 'Complaint catalogue', icon: ClipboardCheck },
      { to: '/app/posts', label: 'Posts', icon: Newspaper },
    ] : user.role === 'supervisor' ? [
      { to: '/app/complaints', label: 'Complaint catalogue', icon: ClipboardCheck },
      { to: '/app/tasks', label: t('nav.cleaningTasks'), icon: ClipboardList },
      { to: '/app/analytics', label: t('nav.reportsAnalytics'), icon: BarChart3 },
      { to: '/app/heatmap', label: t('nav.heatmap'), icon: MapIcon },
      { to: '/app/posts', label: 'Posts', icon: Newspaper },
    ] : user.role === 'contractor' ? [
      { to: '/app/assign-work', label: 'Assign work', icon: ClipboardList },
      { to: '/app/complaints', label: t('common.complaints'), icon: ClipboardCheck },
      { to: '/app/posts', label: 'Posts', icon: Newspaper },
    ] : [
      { to: '/app/complaints', label: t('common.complaints'), icon: ClipboardCheck },
      { to: '/app/posts', label: 'Posts', icon: Newspaper },
    ]),
    { to: '/app/profile', label: t('common.myProfile'), icon: UserRound },
    { to: '/app/security', label: t('common.security'), icon: KeyRound },
  ]

  return (
    <>
      {open && <button className="sidebar-scrim" type="button" aria-label="Close navigation" onClick={onClose} />}
      <aside className={`dashboard-sidebar ${open ? 'sidebar-open' : ''}`}>
        <div className="sidebar-brand"><Link to="/app" aria-label="i-Swachh workspace home"><Brand inverse /></Link></div>
        <div className="sidebar-label">YOUR WORKSPACE</div>
        <nav className="workspace-nav" aria-label={`${details.label} navigation`}>
          {navigation.map((item) => {
            const Icon = item.icon
            const active = item.end ? activePath === item.to : activePath.startsWith(item.to)
            return (
              <Link
                className={`sidebar-link ${active ? 'sidebar-link-active' : ''}`}
                key={item.to}
                to={item.to}
                onClick={onClose}
                aria-current={active ? 'page' : undefined}
              >
                <Icon size={18} /> {item.label}
              </Link>
            )
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-user">
            <div className="avatar">{user.fullName.slice(0, 1).toUpperCase()}</div>
            <div><b>{user.fullName}</b><small>{t(`roles.${user.role}`)}</small></div>
            <button className="sidebar-signout" type="button" onClick={onLogout}><LogOut size={15} /> {t('common.signOut')}</button>
          </div>
        </div>
      </aside>
    </>
  )
}

function Topbar({ title, user, isInnerPage, onBack, onMenu, onLogout }) {
  const { t } = useTranslation()
  return (
    <header className="dashboard-topbar">
      <button className="mobile-menu-button dash-mobile-menu" type="button" onClick={onMenu} aria-label="Open workspace navigation"><Menu size={21} /></button>
      {isInnerPage && (
        <button className="topbar-back-btn" type="button" onClick={onBack} aria-label={t('common.back')}>
          <ArrowLeft size={18} />
          <span>{t('common.back')}</span>
        </button>
      )}
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link to="/app" className="breadcrumb-home">{roleDetails[user.role].workspace}</Link>
        {isInnerPage && (
          <>
            <span className="breadcrumb-slash">/</span>
            <b>{title}</b>
          </>
        )}
      </nav>
      <div className="topbar-actions">
        <Badge tone={roleBadgeTone[user.role]} dot className="topbar-role-badge">{t(`roles.${user.role}`)}</Badge>
        <button className="topbar-avatar" type="button" onClick={onLogout} aria-label={t('common.signOut')}>{user.fullName.slice(0, 1).toUpperCase()}</button>
      </div>
    </header>
  )
}

function getGreeting() {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

function StudentHome({ user }) {
  const [summary, setSummary] = useState({ total: 0, open: 0, assigned: 0, inProgress: 0, resolved: 0, closed: 0 })
  const [notifications, setNotifications] = useState([])
  const [loading, setLoading] = useState(true)
  const navigate = useNavigate()

  useEffect(() => {
    let active = true
    setLoading(true)
    Promise.all([
      api.get('/complaints', { params: { limit: 1 } }),
      api.get('/complaints/notifications'),
    ])
      .then(([complaintRes, notifRes]) => {
        if (!active) return
        if (complaintRes.data?.summary) setSummary(complaintRes.data.summary)
        setNotifications(notifRes.data?.notifications || [])
      })
      .catch(() => {})
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const firstName = (user?.fullName || 'Student').trim().split(/\s+/)[0]
  const todayLabel = new Date().toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
  const inProgressCount = (summary.assigned || 0) + (summary.inProgress || 0)
  const resolvedCount = (summary.resolved || 0) + (summary.closed || 0)

  return (
    <div className="student-home-v2">
      {/* Emerald Greeting Hero Banner */}
      <section className="stud-hero-banner">
        <div className="stud-hero-copy">
          <div className="stud-hero-meta">
            <span className="stud-hero-chip">SCET CAMPUS</span>
            <span className="stud-hero-date">Campus Hygiene Portal · {todayLabel}</span>
          </div>
          <h1>{getGreeting()}, {firstName}!</h1>
        </div>
        <button
          type="button"
          className="stud-hero-cta"
          onClick={() => navigate('/app/complaints?action=report')}
        >
          <Camera size={18} /> Report Issue
        </button>
      </section>

      {/* 4 Live KPI Cards */}
      <div className="stud-kpi-grid">
        <Link to="/app/complaints" className="metric-link">
          <Card className="stud-kpi-card">
            <div className="stud-kpi-top">
              <span>Total Reports</span>
              <span className="stud-kpi-icon skpi-green"><FileText size={16} /></span>
            </div>
            <strong>{loading ? '—' : summary.total}</strong>
            <small>All submitted issues</small>
          </Card>
        </Link>
        <Link to="/app/complaints?status=open" className="metric-link">
          <Card className="stud-kpi-card">
            <div className="stud-kpi-top">
              <span>Pending</span>
              <span className="stud-kpi-icon skpi-amber"><Clock3 size={16} /></span>
            </div>
            <strong className="skpi-val-amber">{loading ? '—' : summary.open}</strong>
            <small>Awaiting review</small>
          </Card>
        </Link>
        <Link to="/app/complaints?status=in-progress" className="metric-link">
          <Card className="stud-kpi-card">
            <div className="stud-kpi-top">
              <span>In Progress</span>
              <span className="stud-kpi-icon skpi-blue"><TrendingUp size={16} /></span>
            </div>
            <strong className="skpi-val-blue">{loading ? '—' : inProgressCount}</strong>
            <small>Team on site</small>
          </Card>
        </Link>
        <Link to="/app/complaints?status=resolved" className="metric-link">
          <Card className="stud-kpi-card">
            <div className="stud-kpi-top">
              <span>Resolved</span>
              <span className="stud-kpi-icon skpi-emerald"><CheckCircle2 size={16} /></span>
            </div>
            <strong className="skpi-val-green">{loading ? '—' : resolvedCount}</strong>
            <small>Verified clean spots</small>
          </Card>
        </Link>
      </div>

      {/* 2 Quick Shortcut Cards */}
      <div className="stud-shortcuts-grid">
        <Link to="/app/complaints" className="stud-shortcut-card">
          <span className="stud-shortcut-icon skpi-green"><ClipboardList size={19} /></span>
          <div>
            <b>My Complaints</b>
            <small>Track reported campus issues</small>
          </div>
          <ChevronRight size={17} />
        </Link>
        <Link to="/app/posts" className="stud-shortcut-card">
          <span className="stud-shortcut-icon skpi-amber"><Award size={19} /></span>
          <div>
            <b>Posts</b>
            <small>Before &amp; after cleanups</small>
          </div>
          <ChevronRight size={17} />
        </Link>
      </div>

      {/* Recent Notifications */}
      <Card className="stud-notif-card">
        <div className="stud-notif-head">
          <div className="stud-notif-title">
            <span className="stud-notif-bell"><Bell size={17} /></span>
            <div>
              <h2>Recent Notifications</h2>
              <small>Live updates on your campus complaints</small>
            </div>
          </div>
          <Link to="/app/complaints" className="task-overview-link">
            My complaints <ArrowRight size={14} />
          </Link>
        </div>

        {notifications.length > 0 ? (
          <div className="stud-notif-list">
            {notifications.slice(0, 6).map((notif) => (
              <Link
                key={notif._id}
                to={notif.complaint?._id ? `/app/complaints/${notif.complaint._id}/details` : '/app/complaints'}
                className="stud-notif-row"
              >
                <span className="stud-notif-shield"><ShieldCheck size={16} /></span>
                <div className="stud-notif-copy">
                  <b>
                    <i className={`stud-notif-dot ${notif.readAt ? 'snd-read' : ''}`} />
                    {notif.type ? notif.type.replaceAll('-', ' ').replace(/\b\w/g, (l) => l.toUpperCase()) : 'Complaint Update'}
                  </b>
                  <p>{notif.message}</p>
                </div>
                <time>{new Date(notif.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</time>
              </Link>
            ))}
          </div>
        ) : (
          <p className="inspect-muted">No notifications yet. Updates on your complaints will appear here.</p>
        )}
      </Card>
    </div>
  )
}

function WorkspaceHome({ user }) {
  const details = roleDetails[user.role]
  const Icon = details.icon
  const [workspace, setWorkspace] = useState(null)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    let active = true
    api.get(`/workspaces/${user.role}`)
      .then(({ data }) => {
        if (active) setWorkspace(data.workspace)
      })
      .catch((requestError) => {
        if (active) setError(getApiError(requestError))
      })
    return () => { active = false }
  }, [user.role, retry])

  return (
    <div className="role-home">
      <PageHeaderBand
        title={details.title}
        action={<Badge tone={user.status === 'active' ? 'success' : 'warning'} dot>{user.status}</Badge>}
      />
      {error && <div className="auth-error workspace-error" role="alert">{error}<button type="button" onClick={() => { setError(''); setRetry((value) => value + 1) }}>Retry</button></div>}
      {['supervisor', 'contractor'].includes(user.role) ? (
        <div className="role-quick-links">
          {user.role === 'supervisor' ? (
            <>
              <Link to="/app/tasks?status=pending-verification" className="role-quick-card">
                <span className="quick-link-icon"><ClipboardCheck size={18} /></span>
                <span><b>Verify cleaning submissions</b><small>Approve or reject worker photos awaiting review</small></span>
                <ChevronRight size={17} />
              </Link>
              <Link to="/app/complaints" className="role-quick-card">
                <span className="quick-link-icon"><ClipboardList size={18} /></span>
                <span><b>Assign &amp; track complaints</b><small>Route open complaints to contractors</small></span>
                <ChevronRight size={17} />
              </Link>
              <Link to="/app/analytics" className="role-quick-card">
                <span className="quick-link-icon"><BarChart3 size={18} /></span>
                <span><b>Reports &amp; analytics</b><small>Review hygiene scores and export reports</small></span>
                <ChevronRight size={17} />
              </Link>
            </>
          ) : (
            <>
              <Link to="/app/tasks?status=pending" className="role-quick-card">
                <span className="quick-link-icon"><ClipboardList size={18} /></span>
                <span><b>Assign open tasks</b><small>Allocate pending cleaning tasks to your workers</small></span>
                <ChevronRight size={17} />
              </Link>
              <Link to="/app/complaints?status=open" className="role-quick-card">
                <span className="quick-link-icon"><ClipboardCheck size={18} /></span>
                <span><b>Review assigned complaints</b><small>Check complaint details and assign workers</small></span>
                <ChevronRight size={17} />
              </Link>
              <Link to="/app/tasks" className="role-quick-card">
                <span className="quick-link-icon"><Users size={18} /></span>
                <span><b>Monitor team progress</b><small>View active, completed, and sent-back work</small></span>
                <ChevronRight size={17} />
              </Link>
            </>
          )}
        </div>
      ) : (
        <>
          <Card className="role-welcome-card">
            <div className="role-welcome-icon"><Icon size={25} /></div>
            <div>
              <span className="panel-eyebrow">YOUR ACCOUNT</span>
              <h2>{user.fullName}</h2>
              <p>{user.email}</p>
              <span className="role-account-note"><Check size={14} /> Your {details.label.toLowerCase()} account is active and verified.</span>
            </div>
          </Card>
          <div className="role-quick-links">
            <Link to="/app/profile" className="role-quick-card">
              <span className="quick-link-icon"><UserRound size={18} /></span>
              <span><b>Update your profile</b><small>Keep your account details current</small></span>
              <ChevronRight size={17} />
            </Link>
            <Link to="/app/security" className="role-quick-card">
              <span className="quick-link-icon"><Shield size={18} /></span>
              <span><b>Account security</b><small>Manage your password and sessions</small></span>
              <ChevronRight size={17} />
            </Link>
          </div>
        </>
      )}
      {user.role === 'admin' && (
        <Card className="admin-shortcut">
          <div className="admin-shortcut-icon"><Users size={20} /></div>
          <div><b>Campus account access</b><p>Review pending role requests and manage account status.</p></div>
          <Link to="/app/accounts" aria-label="Open account management"><ArrowRight size={18} /></Link>
        </Card>
      )}
      {['supervisor', 'contractor', 'worker'].includes(user.role) && <TaskOverview role={user.role} />}
      {['supervisor', 'student', 'faculty'].includes(user.role) && <ComplaintOverview role={user.role} />}
    </div>
  )
}

function ProfilePage({ user, onUserUpdated }) {
  const [name, setName] = useState(user.fullName)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()
    setSubmitting(true)
    setError('')
    try {
      const { data } = await api.patch('/auth/profile', { fullName: name })
      onUserUpdated(data.user)
      toast.success('Profile updated.')
    } catch (requestError) {
      setError(getApiError(requestError))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="settings-page">
      <div className="dashboard-welcome"><div><h1>My profile</h1></div></div>
      <Card className="settings-card">
        <div className="settings-card-heading"><span className="profile-large-avatar">{user.fullName.slice(0, 1).toUpperCase()}</span><div><h2>{user.fullName}</h2><p>{user.email}</p></div><Badge tone={roleBadgeTone[user.role]} dot>{roleDetails[user.role].label}</Badge></div>
        {error && <div className="auth-error" role="alert">{error}</div>}
        <form className="settings-form" onSubmit={handleSubmit}>
          <TextField label="Full name" name="fullName" value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={100} required />
          <label className="field">
            <span className="field-label">Email address</span>
            <input className="input input-readonly" value={user.email} readOnly aria-readonly="true" />
            <span className="field-hint">Email address changes are managed by your administrator.</span>
          </label>
          <div className="settings-form-actions"><Button type="submit" disabled={submitting}>{submitting ? 'Saving…' : 'Save profile'}</Button></div>
        </form>
      </Card>
    </div>
  )
}

function SecurityPage({ onPasswordChanged }) {
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()
    setSubmitting(true)
    setError('')
    const form = event.currentTarget
    const details = Object.fromEntries(new FormData(form).entries())
    if (details.newPassword !== details.confirmPassword) {
      setError('New password and confirmation do not match.')
      setSubmitting(false)
      return
    }

    try {
      const { data } = await api.patch('/auth/password', {
        currentPassword: details.currentPassword,
        newPassword: details.newPassword,
      })
      toast.success(data.message)
      await onPasswordChanged()
    } catch (requestError) {
      setError(getApiError(requestError))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="settings-page">
      <div className="dashboard-welcome"><div><h1>Password & security</h1></div></div>
      <Card className="settings-card security-settings-card">
        <div className="security-info"><span className="security-info-icon"><ShieldCheck size={20} /></span><div><b>Secure campus access</b><p>Your sessions are protected with HTTP-only cookies. Changing your password signs out all active sessions.</p></div></div>
        {error && <div className="auth-error" role="alert">{error}</div>}
        <form className="settings-form" onSubmit={handleSubmit}>
          <TextField label="Current password" name="currentPassword" type="password" autoComplete="current-password" maxLength={72} required />
          <TextField label="New password" name="newPassword" type="password" autoComplete="new-password" minLength={10} maxLength={72} hint="Use 10–72 characters." required />
          <TextField label="Confirm new password" name="confirmPassword" type="password" autoComplete="new-password" minLength={10} maxLength={72} required />
          <div className="settings-form-actions"><Button type="submit" disabled={submitting}>{submitting ? 'Updating…' : 'Change password'}</Button></div>
        </form>
      </Card>
    </div>
  )
}

function StatusBadge({ status }) {
  const tone = status === 'active' ? 'success' : status === 'pending' ? 'warning' : status === 'suspended' || status === 'rejected' ? 'danger' : 'neutral'
  return <Badge tone={tone} dot>{status}</Badge>
}

function AccountsPage({ user }) {
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [busyId, setBusyId] = useState('')

  async function loadUsers() {
    setLoading(true)
    setError('')
    try {
      const { data } = await api.get('/admin/users')
      setUsers(data.users)
    } catch (requestError) {
      setError(getApiError(requestError))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { loadUsers() }, [])

  const filteredUsers = useMemo(() => {
    const query = search.trim().toLowerCase()
    return users.filter((account) => {
      const matchesSearch = !query || `${account.fullName} ${account.email}`.toLowerCase().includes(query)
      return matchesSearch
        && (roleFilter === 'all' || account.role === roleFilter)
        && (statusFilter === 'all' || account.status === statusFilter)
    })
  }, [users, search, roleFilter, statusFilter])

  const pendingCount = users.filter((account) => account.status === 'pending').length

  async function updateAccount(account, action, value) {
    setBusyId(account.id)
    setError('')
    try {
      if (action === 'approval') {
        await api.patch(`/admin/users/${account.id}/approval/${value}`)
      } else {
        await api.patch(`/admin/users/${account.id}/status`, { status: value })
      }
      await loadUsers()
      setBusyId('')
      toast.success(action === 'approval' ? `Account ${value === 'approve' ? 'approved' : 'rejected'}.` : `Account ${value === 'active' ? 'activated' : 'suspended'}.`)
    } catch (requestError) {
      setError(getApiError(requestError))
      setBusyId('')
    }
  }

  return (
    <div className="accounts-page">
      <div className="dashboard-welcome">
        <div><h1>Account management</h1></div>
        <Badge tone={pendingCount ? 'warning' : 'success'} dot>{pendingCount} awaiting review</Badge>
      </div>
      {error && <div className="auth-error" role="alert">{error}</div>}
      <Card className="account-list-card">
        <div className="account-list-heading">
          <div><h2>Campus accounts</h2><p>{users.length} accounts</p></div>
          <Button variant="outline" size="sm" onClick={loadUsers} disabled={loading}>Refresh</Button>
        </div>
        <div className="account-filters">
          <label className="account-search">
            <Search size={16} />
            <input aria-label="Search accounts" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name or email" />
            {search && <button type="button" aria-label="Clear account search" onClick={() => setSearch('')}><X size={14} /></button>}
          </label>
          <SelectField label="Filter by role" aria-label="Filter by role" value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)}>
            <option value="all">All roles</option>
            {Object.entries(roleDetails).map(([role, details]) => <option value={role} key={role}>{details.label}</option>)}
          </SelectField>
          <SelectField label="Filter by status" aria-label="Filter by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
            <option value="all">All statuses</option>
            <option value="pending">Pending</option><option value="active">Active</option><option value="rejected">Rejected</option><option value="suspended">Suspended</option>
          </SelectField>
        </div>
        {loading ? <div className="table-state" role="status">Loading campus accounts…</div> : (
          <div className="account-table-wrap">
            <table className="account-table">
              <thead><tr><th scope="col">Account</th><th scope="col">Role</th><th scope="col">Created</th><th scope="col">Status</th><th scope="col">Access actions</th></tr></thead>
              <tbody>
                {filteredUsers.map((account) => (
                  <tr key={account.id}>
                    <td><div className="account-identity"><span className="account-avatar">{account.fullName.slice(0, 1).toUpperCase()}</span><span><b>{account.fullName}</b><small>{account.email}</small></span></div></td>
                    <td><span className="account-role">{roleDetails[account.role]?.label || account.role}</span></td>
                    <td>{new Date(account.createdAt).toLocaleDateString()}</td>
                    <td><StatusBadge status={account.status} /></td>
                    <td>
                      {account.status === 'pending' ? (
                        <div className="account-actions">
                          <Button size="sm" onClick={() => updateAccount(account, 'approval', 'approve')} disabled={busyId === account.id}><Check size={14} /> Approve</Button>
                          <Button size="sm" variant="danger" onClick={() => updateAccount(account, 'approval', 'reject')} disabled={busyId === account.id}>Reject</Button>
                        </div>
                      ) : account.id === user.id ? (
                        <span className="self-account-note">Your account</span>
                      ) : ['active', 'suspended'].includes(account.status) ? (
                        <Button size="sm" variant={account.status === 'active' ? 'outline' : 'primary'} onClick={() => updateAccount(account, 'status', account.status === 'active' ? 'suspended' : 'active')} disabled={busyId === account.id}>
                          {account.status === 'active' ? 'Suspend' : 'Activate'}
                        </Button>
                      ) : <span className="self-account-note">No actions</span>}
                    </td>
                  </tr>
                ))}
                {filteredUsers.length === 0 && <tr><td className="account-empty" colSpan="5">No accounts match your filters.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}

export default function DashboardPage() {
  const { user, logout, updateUser } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [signoutQueueCount, setSignoutQueueCount] = useState(0)

  async function handleLogout() {
    try {
      const pending = user?.id ? await getUserQueue(user.id).catch(() => []) : []
      if (pending.length > 0) {
        setSignoutQueueCount(pending.length)
        return
      }
      await logout({ discardQueue: false })
      toast.success('You have been signed out.')
      navigate('/login', { replace: true })
    } catch (error) {
      toast.error(getApiError(error))
    }
  }

  async function confirmLogout(discardQueue) {
    setSignoutQueueCount(0)
    await logout({ discardQueue })
    toast.success(discardQueue ? 'Signed out and discarded saved items.' : 'Signed out. Saved items kept on this device.')
    navigate('/login', { replace: true })
  }

  async function handlePasswordChanged() {
    updateUser(null)
    navigate('/login', { replace: true })
  }

  const path = location.pathname
  const title = path.endsWith('/accounts') ? 'Account management'
    : path.endsWith('/resources') ? 'Campus resources'
      : path.endsWith('/schedules') ? 'Cleaning schedules'
        : path.endsWith('/tasks') ? 'Cleaning tasks'
              : path.endsWith('/analytics') ? 'Reports & analytics'
                  : path.endsWith('/heatmap') ? 'Heatmap'
          : path.includes('/assign-work/') ? 'Task workspace'
          : path.endsWith('/assign-work') ? 'Assign work'
          : path.endsWith('/posts') ? 'Posts'
          : path.includes('/complaints/') && path.endsWith('/inspect') ? 'Inspect complaint'
          : path.includes('/complaints/') && path.endsWith('/details') ? 'Complaint details'
          : path.endsWith('/complaints') ? (['admin', 'supervisor'].includes(user.role) ? 'Complaint catalogue' : 'Complaints')
      : path.endsWith('/staff') ? 'Staff management'
    : path.endsWith('/profile') ? 'My profile'
      : path.endsWith('/security') ? 'Password & security'
        : roleNavLabel[user.role]

  if ((path.endsWith('/accounts') || path.endsWith('/resources') || path.endsWith('/staff') || path.endsWith('/schedules')) && user.role !== 'admin') return <Navigate to="/app" replace />
  if ((path.endsWith('/analytics') || path.endsWith('/heatmap') || path.endsWith('/smart-tools')) && !['admin', 'supervisor'].includes(user.role)) return <Navigate to="/app" replace />
  if (path.endsWith('/tasks') && !['admin', 'supervisor'].includes(user.role)) return <Navigate to={user.role === 'worker' || user.role === 'contractor' ? '/app/assign-work' : '/app'} replace />
  if (path.includes('/assign-work') && !['admin', 'supervisor', 'contractor', 'worker'].includes(user.role)) return <Navigate to="/app" replace />
  if (path.includes('/complaints') && !['admin', 'supervisor', 'contractor', 'worker', 'student', 'faculty'].includes(user.role)) return <Navigate to="/app" replace />

  const isInnerPage = path !== '/app' && path !== '/app/'

  function handleBack() {
    if (window.history.length > 1) navigate(-1)
    else navigate('/app')
  }

  return (
    <main className="dashboard-shell dashboard-shell-qab">
      <Sidebar user={user} activePath={path} open={sidebarOpen} onClose={() => setSidebarOpen(false)} onLogout={handleLogout} />
      <section className="dashboard-main">
        <Topbar title={title} user={user} isInnerPage={isInnerPage} onBack={handleBack} onMenu={() => setSidebarOpen(true)} onLogout={handleLogout} />
        <QuickAccessBar role={user.role} />
        <OfflineBanner />
        <div className="dashboard-content">
          <Routes>
            <Route index element={user.role === 'admin'
              ? <Suspense fallback={<div className="table-state" role="status">Loading campus overview…</div>}><AdminDashboardPage /></Suspense>
              : user.role === 'supervisor'
                ? <Suspense fallback={<div className="table-state" role="status">Loading supervisor dashboard…</div>}><SupervisorDashboardPage user={user} /></Suspense>
                : ['student', 'faculty'].includes(user.role)
                  ? <StudentHome user={user} />
                  : user.role === 'worker'
                    ? <Suspense fallback={<div className="table-state" role="status">Loading your dashboard…</div>}><WorkerDashboardPage user={user} /></Suspense>
                    : <WorkspaceHome user={user} />} />
            <Route path="accounts" element={user.role === 'admin' ? <AccountsPage user={user} /> : <Navigate to="/app" replace />} />
            <Route path="resources" element={user.role === 'admin' ? <AdminResourcesPage /> : <Navigate to="/app" replace />} />
            <Route path="staff" element={user.role === 'admin' ? <AdminStaffPage /> : <Navigate to="/app" replace />} />
            <Route path="schedules" element={user.role === 'admin' ? <AdminSchedulesPage /> : <Navigate to="/app" replace />} />
            <Route path="analytics" element={['admin', 'supervisor'].includes(user.role) ? <Suspense fallback={<div className="table-state" role="status">Loading campus analytics…</div>}><AnalyticsPage /></Suspense> : <Navigate to="/app" replace />} />
            <Route path="heatmap" element={['admin', 'supervisor'].includes(user.role) ? <Suspense fallback={<div className="table-state" role="status">Loading campus heatmap…</div>}><HeatmapPage /></Suspense> : <Navigate to="/app" replace />} />
            <Route path="smart-tools" element={<Navigate to="/app/heatmap" replace />} />
            <Route path="tasks" element={['admin', 'supervisor'].includes(user.role) ? <Suspense fallback={<div className="table-state" role="status">Loading task workspace…</div>}><CleaningTasksPage /></Suspense> : <Navigate to={user.role === 'worker' || user.role === 'contractor' ? '/app/assign-work' : '/app'} replace />} />
            <Route path="assign-work/:complaintId" element={['admin', 'supervisor', 'contractor', 'worker'].includes(user.role) ? <Suspense fallback={<div className="table-state" role="status">Loading task workspace…</div>}><AssignedTaskWorkspacePage /></Suspense> : <Navigate to="/app" replace />} />
            <Route path="assign-work" element={['admin', 'supervisor', 'contractor', 'worker'].includes(user.role) ? <Suspense fallback={<div className="table-state" role="status">Loading work queue…</div>}><ContractorAssignWorkPage /></Suspense> : <Navigate to="/app" replace />} />
            <Route path="posts" element={<Suspense fallback={<div className="table-state" role="status">Loading posts…</div>}><PostsPage /></Suspense>} />
            <Route path="complaints/:complaintId/inspect" element={['admin', 'supervisor', 'contractor'].includes(user.role) ? <Suspense fallback={<div className="table-state" role="status">Loading inspection…</div>}><ComplaintInspectPage /></Suspense> : <Navigate to="/app" replace />} />
            <Route path="complaints/:complaintId/details" element={<Suspense fallback={<div className="table-state" role="status">Loading complaint details…</div>}><StudentComplaintDetailPage /></Suspense>} />
            <Route path="complaints" element={['admin', 'supervisor', 'contractor', 'worker', 'student', 'faculty'].includes(user.role) ? <Suspense fallback={<div className="table-state" role="status">Loading complaint catalogue…</div>}><ComplaintsPage /></Suspense> : <Navigate to="/app" replace />} />
            <Route path="profile" element={<ProfilePage user={user} onUserUpdated={updateUser} />} />
            <Route path="security" element={<SecurityPage onPasswordChanged={handlePasswordChanged} />} />
            <Route path="*" element={<Navigate to="/app" replace />} />
          </Routes>
          <footer className="dashboard-footer"><span>i-Swachh SCET · {roleDetails[user.role].label} workspace</span><button type="button" onClick={handleLogout}>Sign out <ArrowRight size={14} /></button></footer>
        </div>
      </section>
      <Modal open={signoutQueueCount > 0} onClose={() => setSignoutQueueCount(0)} title="Unsent offline items">
        <p className="modal-copy">
          {signoutQueueCount} item{signoutQueueCount === 1 ? ' is' : 's are'} not uploaded yet. Keep them for your account on this device, or discard them.
        </p>
        <div className="modal-actions" style={{ gap: 8, flexWrap: 'wrap' }}>
          <Button type="button" variant="outline" onClick={() => setSignoutQueueCount(0)}>Cancel</Button>
          <Button type="button" variant="danger" onClick={() => confirmLogout(true)}>Discard &amp; sign out</Button>
          <Button type="button" onClick={() => confirmLogout(false)}>Keep &amp; sign out</Button>
        </div>
      </Modal>
    </main>
  )
}
