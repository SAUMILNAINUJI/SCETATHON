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
  Menu,
  Search,
  Shield,
  ShieldCheck,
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
const SmartToolsPage = lazy(() => import('./SmartToolsPage.jsx'))
const AdminDashboardPage = lazy(() => import('./AdminDashboardPage.jsx'))
const WorkerTasksView = lazy(() => import('../components/tasks/WorkerTasksView.jsx'))

const roleDetails = {
  admin: {
    label: 'Administrator',
    workspace: 'Campus administration',
    title: 'Your campus, thoughtfully managed.',
    description: 'Review access requests and manage campus accounts from one secure space.',
    icon: ShieldCheck,
  },
  supervisor: {
    label: 'Supervisor',
    workspace: 'Supervisor workspace',
    title: 'Keep campus work verified and accountable.',
    description: 'Review cleaning submissions, monitor complaint resolution, and follow the campus audit trail.',
    icon: ClipboardCheck,
  },
  contractor: {
    label: 'Contractor',
    workspace: 'Contractor workspace',
    title: 'Welcome to your contractor workspace.',
    description: 'Your approved account gives you access to your contractor area.',
    icon: Building2,
  },
  worker: {
    label: 'Worker',
    workspace: 'Worker workspace',
    title: 'Welcome to your worker workspace.',
    description: 'Your approved account gives you access to your worker area.',
    icon: Leaf,
  },
  student: {
    label: 'Student',
    workspace: 'Student community',
    title: 'A cleaner campus starts with all of us.',
    description: 'Your student account is ready to be part of the i-Swachh SCET community.',
    icon: Users,
  },
  faculty: {
    label: 'Faculty',
    workspace: 'Faculty community',
    title: 'A healthier campus, built together.',
    description: 'Your faculty account is ready to be part of the i-Swachh SCET community.',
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
  const navigation = [
    { to: '/app', label: t(`nav.${user.role === 'admin' ? 'adminOverview' : `${user.role}Home`}`), icon: details.icon, end: true },
    ...(user.role === 'admin' ? [
      { to: '/app/resources', label: t('nav.campusResources'), icon: Building2 },
      { to: '/app/tasks', label: t('nav.cleaningTasks'), icon: ClipboardList },
      { to: '/app/analytics', label: t('nav.reportsAnalytics'), icon: BarChart3 },
      { to: '/app/smart-tools', label: t('nav.hotspotsPriorities'), icon: Flame },
      { to: '/app/schedules', label: t('nav.cleaningSchedules'), icon: CalendarClock },
      { to: '/app/staff', label: t('nav.staffManagement'), icon: ClipboardList },
      { to: '/app/accounts', label: t('nav.accountManagement'), icon: Users },
    ] : ['supervisor', 'contractor', 'worker'].includes(user.role) ? [
      { to: '/app/tasks', label: t('nav.cleaningTasks'), icon: ClipboardList },
      ...(user.role === 'supervisor' ? [
        { to: '/app/analytics', label: t('nav.reportsAnalytics'), icon: BarChart3 },
        { to: '/app/smart-tools', label: t('nav.hotspotsPriorities'), icon: Flame },
      ] : []),
    ] : []),
    ...(['admin', 'supervisor', 'contractor', 'worker', 'student', 'faculty'].includes(user.role) ? [
      { to: '/app/complaints', label: t('common.complaints'), icon: ClipboardCheck },
    ] : []),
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

function StudentHome({ user }) {
  const { t } = useTranslation()
  const [reports, setReports] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const navigate = useNavigate()

  useEffect(() => {
    let active = true
    setLoading(true)
    api.get('/complaints', { params: { limit: 10 } })
      .then(({ data }) => {
        if (active) setReports(data.complaints || [])
      })
      .catch((requestError) => {
        if (active) setError(getApiError(requestError))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  return (
    <div className="student-home">
      <PageHeaderBand
        kicker={t('student.kicker')}
        title={t('student.heroTitle')}
        description={t('student.heroDescription')}
        action={(
          <Button
            size="lg"
            className="student-scan-cta phb-cta-light"
            onClick={() => navigate('/app/complaints?action=report')}
          >
            <Camera size={20} /> {t('nav.scanAndReport')}
          </Button>
        )}
      />

      <section className="student-section" aria-labelledby="student-categories-heading">
        <div className="student-section-heading">
          <h2 id="student-categories-heading">{t('student.reportByProblem')}</h2>
        </div>
        <div className="student-category-grid">
          {COMPLAINT_CATEGORY_ITEMS.map((item) => {
            const Icon = item.icon
            return (
              <Link
                key={item.key}
                to={`/app/complaints?category=${encodeURIComponent(item.key)}`}
                className="student-category-tile"
              >
                <span className="student-category-icon"><Icon size={20} /></span>
                <span>{t(`categories.${item.key}`)}</span>
              </Link>
            )
          })}
        </div>
      </section>

      <section className="student-section" aria-labelledby="student-reports-heading">
        <div className="student-section-heading">
          <h2 id="student-reports-heading">{t('student.myReports')}</h2>
          <Link to="/app/complaints" className="task-overview-link">
            {t('student.viewAll')} <ArrowRight size={14} />
          </Link>
        </div>

        {error && <div className="auth-error" role="alert">{error}</div>}

        {loading ? (
          <Card><div className="table-state" role="status">Loading your reports…</div></Card>
        ) : reports.length ? (
          <div className="student-reports-grid">
            {reports.map((report) => {
              const currentIndex = COMPLAINT_STATUS_STEPS.indexOf(report.status)
              return (
                <Link key={report._id} to="/app/complaints" className="student-report-card">
                  <div className="student-report-top">
                    <div>
                      <h3>{report.title}</h3>
                      <p>{report.resource?.name || 'Campus location'}</p>
                    </div>
                    <Badge
                      tone={report.isOverdue ? 'warning' : report.status === 'closed' ? 'success' : report.status === 'resolved' ? 'teal' : 'neutral'}
                      dot
                    >
                      {report.isOverdue ? 'Overdue' : COMPLAINT_STATUS_NAMES[report.status] || report.status}
                    </Badge>
                  </div>
                  <ol className="complaint-status-stepper" aria-label="Complaint status">
                    {COMPLAINT_STATUS_STEPS.map((status, index) => (
                      <li
                        key={status}
                        className={index < currentIndex ? 'step-complete' : index === currentIndex ? 'step-current' : ''}
                      >
                        <span>{index < currentIndex ? '✓' : index + 1}</span>
                        <small>{COMPLAINT_STATUS_NAMES[status]}</small>
                      </li>
                    ))}
                  </ol>
                </Link>
              )
            })}
          </div>
        ) : (
          <Card className="student-empty-reports">
            <p>You have not submitted any reports yet.</p>
            <Button onClick={() => navigate('/app/complaints?action=report')}>
              <Camera size={16} /> Scan and Report
            </Button>
          </Card>
        )}
      </section>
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
        kicker={details.workspace}
        title={details.title}
        description={workspace?.description || details.description}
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
      <div className="dashboard-welcome"><div><span className="section-kicker">ACCOUNT SETTINGS</span><h1>Your profile</h1><p>Manage the personal details associated with your campus account.</p></div></div>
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
      <div className="dashboard-welcome"><div><span className="section-kicker">ACCOUNT SETTINGS</span><h1>Password & security</h1><p>Change your password to keep your campus account protected.</p></div></div>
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
        <div><span className="section-kicker">ADMINISTRATION</span><h1>Account management</h1><p>Review membership requests and manage campus account access.</p></div>
        <Badge tone={pendingCount ? 'warning' : 'success'} dot>{pendingCount} awaiting review</Badge>
      </div>
      {error && <div className="auth-error" role="alert">{error}</div>}
      <Card className="account-list-card">
        <div className="account-list-heading">
          <div><h2>Campus accounts</h2><p>{users.length} accounts · Approval roles: worker, contractor, supervisor</p></div>
          <Button variant="outline" size="sm" onClick={loadUsers} disabled={loading}>Refresh list</Button>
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
        <div className="account-list-foot"><Shield size={14} /> Only an administrator can approve requests or change account status.</div>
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
                  : path.endsWith('/smart-tools') ? 'Hotspots & priorities'
          : path.endsWith('/complaints') ? 'Complaints'
      : path.endsWith('/staff') ? 'Staff management'
    : path.endsWith('/profile') ? 'My profile'
      : path.endsWith('/security') ? 'Password & security'
        : roleNavLabel[user.role]

  if ((path.endsWith('/accounts') || path.endsWith('/resources') || path.endsWith('/staff') || path.endsWith('/schedules')) && user.role !== 'admin') return <Navigate to="/app" replace />
  if ((path.endsWith('/analytics') || path.endsWith('/smart-tools')) && !['admin', 'supervisor'].includes(user.role)) return <Navigate to="/app" replace />
  if (path.endsWith('/tasks') && !['admin', 'supervisor', 'contractor', 'worker'].includes(user.role)) return <Navigate to="/app" replace />
  if (path.endsWith('/complaints') && !['admin', 'supervisor', 'contractor', 'worker', 'student', 'faculty'].includes(user.role)) return <Navigate to="/app" replace />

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
              : user.role === 'student'
                ? <StudentHome user={user} />
                : user.role === 'worker'
                  ? <Suspense fallback={<div className="table-state" role="status">Loading your tasks…</div>}><WorkerTasksView /></Suspense>
                  : <WorkspaceHome user={user} />} />
            <Route path="accounts" element={user.role === 'admin' ? <AccountsPage user={user} /> : <Navigate to="/app" replace />} />
            <Route path="resources" element={user.role === 'admin' ? <AdminResourcesPage /> : <Navigate to="/app" replace />} />
            <Route path="staff" element={user.role === 'admin' ? <AdminStaffPage /> : <Navigate to="/app" replace />} />
            <Route path="schedules" element={user.role === 'admin' ? <AdminSchedulesPage /> : <Navigate to="/app" replace />} />
            <Route path="analytics" element={['admin', 'supervisor'].includes(user.role) ? <Suspense fallback={<div className="table-state" role="status">Loading campus analytics…</div>}><AnalyticsPage /></Suspense> : <Navigate to="/app" replace />} />
            <Route path="smart-tools" element={['admin', 'supervisor'].includes(user.role) ? <Suspense fallback={<div className="table-state" role="status">Loading campus insights…</div>}><SmartToolsPage /></Suspense> : <Navigate to="/app" replace />} />
            <Route path="tasks" element={['admin', 'supervisor', 'contractor', 'worker'].includes(user.role) ? <Suspense fallback={<div className="table-state" role="status">Loading task workspace…</div>}><CleaningTasksPage /></Suspense> : <Navigate to="/app" replace />} />
            <Route path="complaints" element={['admin', 'supervisor', 'contractor', 'worker', 'student', 'faculty'].includes(user.role) ? <Suspense fallback={<div className="table-state" role="status">Loading complaint centre…</div>}><ComplaintsPage /></Suspense> : <Navigate to="/app" replace />} />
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
