import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import {
  ArrowRight,
  BadgeCheck,
  BarChart3,
  Building2,
  CalendarClock,
  Check,
  ChevronRight,
  CircleHelp,
  ClipboardCheck,
  Flame,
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
import { toast } from 'sonner'
import Brand from '../components/Brand.jsx'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import SelectField from '../components/ui/SelectField.jsx'
import TextField from '../components/ui/TextField.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { api, getApiError } from '../lib/api.js'
import AdminResourcesPage from './AdminResourcesPage.jsx'
import AdminStaffPage from './AdminStaffPage.jsx'
import AdminSchedulesPage from './AdminSchedulesPage.jsx'
import TaskOverview from '../components/tasks/TaskOverview.jsx'
import ComplaintOverview from '../components/complaints/ComplaintOverview.jsx'

const CleaningTasksPage = lazy(() => import('./CleaningTasksPage.jsx'))
const ComplaintsPage = lazy(() => import('./ComplaintsPage.jsx'))
const AnalyticsPage = lazy(() => import('./AnalyticsPage.jsx'))
const SmartToolsPage = lazy(() => import('./SmartToolsPage.jsx'))
const AdminDashboardPage = lazy(() => import('./AdminDashboardPage.jsx'))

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
  const details = roleDetails[user.role]
  const navigation = [
    { to: '/app', label: roleNavLabel[user.role], icon: details.icon, end: true },
    ...(user.role === 'admin' ? [
      { to: '/app/resources', label: 'Campus resources', icon: Building2 },
      { to: '/app/tasks', label: 'Cleaning tasks', icon: ClipboardList },
      { to: '/app/analytics', label: 'Reports & analytics', icon: BarChart3 },
      { to: '/app/smart-tools', label: 'Hotspots & priorities', icon: Flame },
      { to: '/app/schedules', label: 'Cleaning schedules', icon: CalendarClock },
      { to: '/app/staff', label: 'Staff management', icon: ClipboardList },
      { to: '/app/accounts', label: 'Account management', icon: Users },
    ] : ['supervisor', 'contractor', 'worker'].includes(user.role) ? [
      { to: '/app/tasks', label: 'Cleaning tasks', icon: ClipboardList },
      ...(user.role === 'supervisor' ? [
        { to: '/app/analytics', label: 'Reports & analytics', icon: BarChart3 },
        { to: '/app/smart-tools', label: 'Hotspots & priorities', icon: Flame },
      ] : []),
    ] : []),
    ...(['admin', 'supervisor', 'student', 'faculty'].includes(user.role) ? [
      { to: '/app/complaints', label: 'Complaints', icon: ClipboardCheck },
    ] : []),
    { to: '/app/profile', label: 'My profile', icon: UserRound },
    { to: '/app/security', label: 'Password & security', icon: KeyRound },
  ]

  return (
    <>
      {open && <button className="sidebar-scrim" type="button" aria-label="Close navigation" onClick={onClose} />}
      <aside className={`dashboard-sidebar ${open ? 'sidebar-open' : ''}`}>
        <div className="sidebar-brand"><Link to="/app" aria-label="i-Swachh workspace home"><Brand /></Link></div>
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
          <div className="sidebar-help">
            <span className="sidebar-help-icon"><CircleHelp size={17} /></span>
            <div><b>Need a hand?</b><small>Your campus administrator can help</small></div>
          </div>
          <Link className="sidebar-link sidebar-exit" to="/"><ArrowRight className="exit-arrow" size={17} /> Back to website</Link>
          <div className="sidebar-user">
            <div className="avatar">{user.fullName.slice(0, 1).toUpperCase()}</div>
            <div><b>{user.fullName}</b><small>{details.label}</small></div>
            <button className="icon-button" type="button" aria-label="Sign out" onClick={onLogout}><LogOut size={16} /></button>
          </div>
        </div>
      </aside>
    </>
  )
}

function Topbar({ title, user, onMenu, onLogout }) {
  return (
    <header className="dashboard-topbar">
      <button className="mobile-menu-button dash-mobile-menu" type="button" onClick={onMenu} aria-label="Open workspace navigation"><Menu size={21} /></button>
      <div className="breadcrumb"><span>{roleDetails[user.role].workspace}</span><span className="breadcrumb-slash">/</span><b>{title}</b></div>
      <div className="topbar-actions">
        <Badge tone={roleBadgeTone[user.role]} dot>{roleDetails[user.role].label}</Badge>
        <button className="topbar-avatar" type="button" onClick={onLogout} aria-label="Sign out">{user.fullName.slice(0, 1).toUpperCase()}</button>
      </div>
    </header>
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
      <div className="dashboard-welcome">
        <div>
          <span className="section-kicker">{details.workspace}</span>
          <h1>{details.title}</h1>
          <p>{workspace?.description || details.description}</p>
        </div>
        <Badge tone={user.status === 'active' ? 'success' : 'warning'} dot>{user.status}</Badge>
      </div>
      {error && <div className="auth-error workspace-error" role="alert">{error}<button type="button" onClick={() => { setError(''); setRetry((value) => value + 1) }}>Retry</button></div>}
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

  async function handleLogout() {
    try {
      await logout()
      toast.success('You have been signed out.')
      navigate('/login', { replace: true })
    } catch (error) {
      toast.error(getApiError(error))
    }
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
  if (path.endsWith('/complaints') && !['admin', 'supervisor', 'student', 'faculty'].includes(user.role)) return <Navigate to="/app" replace />

  return (
    <main className="dashboard-shell">
      <Sidebar user={user} activePath={path} open={sidebarOpen} onClose={() => setSidebarOpen(false)} onLogout={handleLogout} />
      <section className="dashboard-main">
        <Topbar title={title} user={user} onMenu={() => setSidebarOpen(true)} onLogout={handleLogout} />
        <div className="dashboard-content">
          <Routes>
            <Route index element={user.role === 'admin'
              ? <Suspense fallback={<div className="table-state" role="status">Loading campus overview…</div>}><AdminDashboardPage /></Suspense>
              : <WorkspaceHome user={user} />} />
            <Route path="accounts" element={user.role === 'admin' ? <AccountsPage user={user} /> : <Navigate to="/app" replace />} />
            <Route path="resources" element={user.role === 'admin' ? <AdminResourcesPage /> : <Navigate to="/app" replace />} />
            <Route path="staff" element={user.role === 'admin' ? <AdminStaffPage /> : <Navigate to="/app" replace />} />
            <Route path="schedules" element={user.role === 'admin' ? <AdminSchedulesPage /> : <Navigate to="/app" replace />} />
            <Route path="analytics" element={['admin', 'supervisor'].includes(user.role) ? <Suspense fallback={<div className="table-state" role="status">Loading campus analytics…</div>}><AnalyticsPage /></Suspense> : <Navigate to="/app" replace />} />
            <Route path="smart-tools" element={['admin', 'supervisor'].includes(user.role) ? <Suspense fallback={<div className="table-state" role="status">Loading campus insights…</div>}><SmartToolsPage /></Suspense> : <Navigate to="/app" replace />} />
            <Route path="tasks" element={['admin', 'supervisor', 'contractor', 'worker'].includes(user.role) ? <Suspense fallback={<div className="table-state" role="status">Loading task workspace…</div>}><CleaningTasksPage /></Suspense> : <Navigate to="/app" replace />} />
            <Route path="complaints" element={['admin', 'supervisor', 'student', 'faculty'].includes(user.role) ? <Suspense fallback={<div className="table-state" role="status">Loading complaint centre…</div>}><ComplaintsPage /></Suspense> : <Navigate to="/app" replace />} />
            <Route path="profile" element={<ProfilePage user={user} onUserUpdated={updateUser} />} />
            <Route path="security" element={<SecurityPage onPasswordChanged={handlePasswordChanged} />} />
            <Route path="*" element={<Navigate to="/app" replace />} />
          </Routes>
          <footer className="dashboard-footer"><span>i-Swachh SCET · {roleDetails[user.role].label} workspace</span><button type="button" onClick={handleLogout}>Sign out <ArrowRight size={14} /></button></footer>
        </div>
      </section>
    </main>
  )
}
