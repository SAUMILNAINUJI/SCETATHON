import { useEffect, useMemo, useRef, useState } from 'react'
import {
  BarChart3,
  Bell,
  Building2,
  CalendarClock,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Flame,
  Globe,
  Home,
  KeyRound,
  MoreHorizontal,
  Plus,
  Search,
  UserRound,
  Users,
  X,
} from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api } from '../../lib/api.js'
import LanguageSwitcher from '../ui/LanguageSwitcher.jsx'

const LANGUAGES = [
  { code: 'en', label: 'English', short: 'EN' },
  { code: 'gu', label: 'ગુજરાતી', short: 'ગુ' },
  { code: 'hi', label: 'हिन्दी', short: 'हि' },
]

function getInitialLanguage() {
  if (typeof window === 'undefined') return 'en'
  const stored = window.localStorage?.getItem('iswachh-lang') || 'en'
  return LANGUAGES.some((item) => item.code === stored) ? stored : 'en'
}

function getAllPagesForRole(role) {
  const base = [{ label: 'Home', to: '/app', icon: Home }]
  if (role === 'admin') {
    return [
      ...base,
      { label: 'Campus resources', to: '/app/resources', icon: Building2 },
      { label: 'Cleaning tasks', to: '/app/tasks', icon: ClipboardList },
      { label: 'Complaints', to: '/app/complaints', icon: ClipboardCheck },
      { label: 'Reports & analytics', to: '/app/analytics', icon: BarChart3 },
      { label: 'Hotspots & priorities', to: '/app/smart-tools', icon: Flame },
      { label: 'Cleaning schedules', to: '/app/schedules', icon: CalendarClock },
      { label: 'Staff management', to: '/app/staff', icon: Users },
      { label: 'Account management', to: '/app/accounts', icon: Users },
      { label: 'My profile', to: '/app/profile', icon: UserRound },
      { label: 'Password & security', to: '/app/security', icon: KeyRound },
    ]
  }
  if (role === 'supervisor') {
    return [
      ...base,
      { label: 'Cleaning tasks', to: '/app/tasks', icon: ClipboardList },
      { label: 'Verify submissions', to: '/app/tasks?status=pending-verification', icon: CheckCircle2 },
      { label: 'Complaints', to: '/app/complaints', icon: ClipboardCheck },
      { label: 'Reports & analytics', to: '/app/analytics', icon: BarChart3 },
      { label: 'Hotspots & priorities', to: '/app/smart-tools', icon: Flame },
      { label: 'My profile', to: '/app/profile', icon: UserRound },
      { label: 'Password & security', to: '/app/security', icon: KeyRound },
    ]
  }
  if (role === 'contractor') {
    return [
      ...base,
      { label: 'Cleaning tasks', to: '/app/tasks', icon: ClipboardList },
      { label: 'New complaints', to: '/app/complaints?status=open', icon: ClipboardCheck },
      { label: 'All complaints', to: '/app/complaints', icon: ClipboardCheck },
      { label: 'My profile', to: '/app/profile', icon: UserRound },
      { label: 'Password & security', to: '/app/security', icon: KeyRound },
    ]
  }
  if (role === 'worker') {
    return [
      ...base,
      { label: 'To do', to: '/app/tasks?tab=todo', icon: ClipboardList },
      { label: 'Done', to: '/app/tasks?tab=done', icon: CheckCircle2 },
      { label: 'Complaints', to: '/app/complaints', icon: ClipboardCheck },
      { label: 'My profile', to: '/app/profile', icon: UserRound },
      { label: 'Password & security', to: '/app/security', icon: KeyRound },
    ]
  }
  return [
    ...base,
    { label: 'My reports', to: '/app/complaints', icon: ClipboardCheck },
    { label: 'Scan and Report', to: '/app/complaints?action=report', icon: Camera },
    { label: 'Notifications', to: '/app/complaints?view=notifications', icon: Bell },
    { label: 'My profile', to: '/app/profile', icon: UserRound },
    { label: 'Password & security', to: '/app/security', icon: KeyRound },
  ]
}

function getMobileItems(role, counts) {
  if (role === 'worker') {
    return [
      { key: 'home', label: 'Home', to: '/app', icon: Home, exact: true },
      { key: 'todo', label: 'To do', to: '/app/tasks?tab=todo', icon: ClipboardList, badge: counts.tasks },
      { key: 'scan', label: 'Scan', to: '/app/tasks?scan=1', icon: Camera, center: true },
      { key: 'done', label: 'Done', to: '/app/tasks?tab=done', icon: CheckCircle2 },
      { key: 'profile', label: 'Profile', to: '/app/profile', icon: UserRound },
    ]
  }
  if (role === 'contractor') {
    return [
      { key: 'home', label: 'Home', to: '/app', icon: Home, exact: true },
      { key: 'assign', label: 'Assign', to: '/app/tasks?status=pending', icon: ClipboardList, badge: counts.tasks },
      { key: 'complaints', label: 'Complaints', to: '/app/complaints?status=open', icon: ClipboardCheck, center: true, badge: counts.complaints },
      { key: 'team', label: 'Team', to: '/app/tasks', icon: Users },
      { key: 'profile', label: 'Profile', to: '/app/profile', icon: UserRound },
    ]
  }
  if (role === 'supervisor') {
    return [
      { key: 'home', label: 'Home', to: '/app', icon: Home, exact: true },
      { key: 'verify', label: 'Verify', to: '/app/tasks?status=pending-verification', icon: CheckCircle2, badge: counts.tasks },
      { key: 'scan', label: 'Scan', to: '/app/tasks?scan=1', icon: Camera, center: true },
      { key: 'complaints', label: 'Complaints', to: '/app/complaints', icon: ClipboardCheck, badge: counts.complaints },
      { key: 'more', label: 'More', icon: MoreHorizontal, isMore: true },
    ]
  }
  if (role === 'admin') {
    return [
      { key: 'home', label: 'Home', to: '/app', icon: Home, exact: true },
      { key: 'complaints', label: 'Complaints', to: '/app/complaints', icon: ClipboardCheck, badge: counts.complaints },
      { key: 'add', label: 'Add', to: '/app/resources', icon: Plus, center: true },
      { key: 'reports', label: 'Reports', to: '/app/analytics', icon: BarChart3 },
      { key: 'more', label: 'More', icon: MoreHorizontal, isMore: true },
    ]
  }
  // student / faculty
  return [
    { key: 'home', label: 'Home', to: '/app', icon: Home, exact: true },
    { key: 'reports', label: 'My reports', to: '/app/complaints', icon: ClipboardList },
    { key: 'scan', label: 'Report', to: '/app/complaints?action=report', icon: Camera, center: true },
    { key: 'notifications', label: 'Alerts', to: '/app/complaints?view=notifications', icon: Bell, badge: counts.complaints },
    { key: 'profile', label: 'Profile', to: '/app/profile', icon: UserRound },
  ]
}

function getDesktopActions(role) {
  if (role === 'admin') {
    return [
      { label: 'Complaints', to: '/app/complaints', icon: ClipboardCheck },
      { label: 'Add resource', to: '/app/resources', icon: Plus },
      { label: 'Reports', to: '/app/analytics', icon: BarChart3 },
      { label: 'Staff', to: '/app/staff', icon: Users },
    ]
  }
  if (role === 'supervisor') {
    return [
      { label: 'Verify work', to: '/app/tasks?status=pending-verification', icon: CheckCircle2 },
      { label: 'Complaints', to: '/app/complaints', icon: ClipboardCheck },
      { label: 'Reports', to: '/app/analytics', icon: BarChart3 },
      { label: 'Hotspots', to: '/app/smart-tools', icon: Flame },
    ]
  }
  if (role === 'contractor') {
    return [
      { label: 'Assign tasks', to: '/app/tasks?status=pending', icon: ClipboardList },
      { label: 'New complaints', to: '/app/complaints?status=open', icon: ClipboardCheck },
      { label: 'Task board', to: '/app/tasks', icon: Users },
    ]
  }
  if (role === 'worker') {
    return [
      { label: 'To do', to: '/app/tasks?tab=todo', icon: ClipboardList },
      { label: 'Scan QR', to: '/app/tasks?scan=1', icon: Camera },
      { label: 'Done', to: '/app/tasks?tab=done', icon: CheckCircle2 },
    ]
  }
  return [
    { label: 'Scan and Report', to: '/app/complaints?action=report', icon: Camera },
    { label: 'My reports', to: '/app/complaints', icon: ClipboardList },
    { label: 'Profile', to: '/app/profile', icon: UserRound },
  ]
}

export default function QuickAccessBar({ role }) {
  const { t } = useTranslation()
  const location = useLocation()
  const navigate = useNavigate()
  const searchInputRef = useRef(null)
  const searchContainerRef = useRef(null)

  const [moreOpen, setMoreOpen] = useState(false)
  const [language, setLanguage] = useState(getInitialLanguage)
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine))
  const [counts, setCounts] = useState({ complaints: 0, tasks: 0 })

  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [searchData, setSearchData] = useState({ complaints: [], resources: [], loaded: false })

  useEffect(() => {
    const onOnline = () => setOnline(true)
    const onOffline = () => setOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  useEffect(() => {
    let active = true
    const requests = [api.get('/complaints/notifications')]
    const hasTasks = ['admin', 'supervisor', 'contractor', 'worker'].includes(role)
    if (hasTasks) requests.push(api.get('/tasks/notifications', { params: { limit: 1 } }))

    Promise.allSettled(requests).then(([complaintRes, taskRes]) => {
      if (!active) return
      setCounts({
        complaints: complaintRes.status === 'fulfilled' ? (complaintRes.value.data?.unreadCount || 0) : 0,
        tasks: taskRes && taskRes.status === 'fulfilled' ? (taskRes.value.data?.unreadCount || 0) : 0,
      })
    })
    return () => { active = false }
  }, [role, location.pathname])

  useEffect(() => {
    function handleKeyDown(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen(true)
        requestAnimationFrame(() => searchInputRef.current?.focus())
      } else if (event.key === 'Escape') {
        setSearchOpen(false)
        setMoreOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  useEffect(() => {
    if (!searchOpen || searchData.loaded) return undefined
    let active = true
    Promise.allSettled([
      api.get('/complaints', { params: { limit: 20 } }),
      api.get('/complaints/resources'),
    ]).then(([complaintRes, resourceRes]) => {
      if (!active) return
      setSearchData({
        complaints: complaintRes.status === 'fulfilled' ? (complaintRes.value.data?.complaints || []) : [],
        resources: resourceRes.status === 'fulfilled' ? (resourceRes.value.data?.resources || []) : [],
        loaded: true,
      })
    })
    return () => { active = false }
  }, [searchOpen, searchData.loaded])

  useEffect(() => {
    function handleClickOutside(event) {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target)) {
        setSearchOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  useEffect(() => {
    setMoreOpen(false)
    setSearchOpen(false)
  }, [location.pathname, location.search])

  function changeLanguage(nextCode) {
    setLanguage(nextCode)
    try {
      window.localStorage?.setItem('iswachh-lang', nextCode)
      document.documentElement.lang = nextCode
    } catch {
      // Ignore storage errors
    }
  }

  const allPages = useMemo(() => getAllPagesForRole(role).map((item) => ({
    ...item,
    label: t({
      'Home': 'common.home',
      'Campus resources': 'nav.campusResources',
      'Cleaning tasks': 'nav.cleaningTasks',
      'Complaints': 'common.complaints',
      'Reports & analytics': 'nav.reportsAnalytics',
      'Hotspots & priorities': 'nav.hotspotsPriorities',
      'Cleaning schedules': 'nav.cleaningSchedules',
      'Staff management': 'nav.staffManagement',
      'Account management': 'nav.accountManagement',
      'My profile': 'common.myProfile',
      'Password & security': 'common.security',
      'Verify submissions': 'nav.verifyWork',
      'New complaints': 'nav.newComplaints',
      'All complaints': 'common.complaints',
      'To do': 'nav.todo',
      'Done': 'nav.done',
      'My reports': 'nav.myReports',
      'Scan and Report': 'nav.scanAndReport',
      'Notifications': 'common.notifications',
    }[item.label] || item.label),
  })), [role, t])
  const mobileItems = useMemo(() => getMobileItems(role, counts).map((item) => ({
    ...item,
    label: t({
      'Home': 'common.home',
      'To do': 'nav.todo',
      'Scan': 'nav.scan',
      'Done': 'nav.done',
      'Profile': 'common.profile',
      'Assign': 'nav.assign',
      'Complaints': 'common.complaints',
      'Team': 'nav.team',
      'Verify': 'nav.verify',
      'More': 'common.more',
      'Add': 'nav.add',
      'Reports': 'nav.reports',
      'My reports': 'nav.myReports',
      'Report': 'nav.report',
      'Alerts': 'common.alerts',
    }[item.label] || item.label),
  })), [role, counts, t])
  const desktopActions = useMemo(() => getDesktopActions(role).map((item) => ({
    ...item,
    label: t({
      'Complaints': 'common.complaints',
      'Add resource': 'nav.addResource',
      'Reports': 'nav.reports',
      'Staff': 'nav.staff',
      'Verify work': 'nav.verifyWork',
      'Hotspots': 'nav.hotspots',
      'Assign tasks': 'nav.assignTasks',
      'New complaints': 'nav.newComplaints',
      'Task board': 'nav.taskBoard',
      'To do': 'nav.todo',
      'Scan QR': 'nav.scanQr',
      'Done': 'nav.done',
      'Scan and Report': 'nav.scanAndReport',
      'My reports': 'nav.myReports',
      'Profile': 'common.profile',
    }[item.label] || item.label),
  })), [role, t])
  const totalUnread = counts.complaints + counts.tasks

  const morePages = useMemo(() => {
    const shownPaths = new Set(mobileItems.filter((i) => i.to).map((i) => i.to.split('?')[0]))
    return allPages.filter((page) => !shownPaths.has(page.to.split('?')[0]))
  }, [allPages, mobileItems])

  const searchResults = useMemo(() => {
    const trimmed = query.trim().toLowerCase()
    const pages = allPages.filter((p) => !trimmed || p.label.toLowerCase().includes(trimmed)).slice(0, 5)
    const places = trimmed
      ? searchData.resources
        .filter((r) => `${r.name} ${r.resourceId} ${r.type}`.toLowerCase().includes(trimmed))
        .slice(0, 4)
      : []
    const complaints = trimmed
      ? searchData.complaints
        .filter((c) => `${c._id} ${c.title} ${c.resource?.name || ''}`.toLowerCase().includes(trimmed))
        .slice(0, 4)
      : []
    return { pages, places, complaints }
  }, [query, allPages, searchData])

  function isItemActive(item) {
    if (!item.to) return false
    const [targetPath, targetQuery] = item.to.split('?')
    if (item.exact) return location.pathname === targetPath
    if (targetQuery && location.pathname === targetPath) {
      return location.search.includes(targetQuery)
    }
    return location.pathname === targetPath && !location.search.includes('scan=1')
  }

  function jumpTo(to) {
    setSearchOpen(false)
    setQuery('')
    navigate(to)
  }

  return (
    <>
      {/* Desktop Sticky Quick Access Bar */}
      <div className="qab-desktop" role="region" aria-label="Quick actions">
        <div className="qab-desktop-actions">
          {desktopActions.map((action) => {
            const Icon = action.icon
            return (
              <Link key={action.to} to={action.to} className="qab-action-pill">
                <Icon size={15} aria-hidden="true" />
                <span>{action.label}</span>
              </Link>
            )
          })}
        </div>

        <div className="qab-desktop-utils">
          <div className="qab-search-wrap" ref={searchContainerRef}>
            <Search size={15} className="qab-search-icon" aria-hidden="true" />
            <input
              ref={searchInputRef}
              type="search"
              className="qab-search-input"
              placeholder={t('common.quickSearchPlaceholder')}
              value={query}
              onFocus={() => setSearchOpen(true)}
              onChange={(event) => {
                setQuery(event.target.value)
                setSearchOpen(true)
              }}
              aria-label="Quick search"
            />
            <kbd className="qab-kbd">Ctrl K</kbd>

            {searchOpen && (
              <div className="qab-search-dropdown" role="listbox" aria-label="Search results">
                {searchResults.pages.length > 0 && (
                  <div className="qab-search-group">
                    <span className="qab-search-heading">{t('common.pages')}</span>
                    {searchResults.pages.map((page) => {
                      const Icon = page.icon
                      return (
                        <button key={page.to} type="button" className="qab-search-item" onClick={() => jumpTo(page.to)}>
                          <Icon size={15} aria-hidden="true" />
                          <span>{page.label}</span>
                        </button>
                      )
                    })}
                  </div>
                )}

                {searchResults.places.length > 0 && (
                  <div className="qab-search-group">
                    <span className="qab-search-heading">{t('common.places')}</span>
                    {searchResults.places.map((place) => (
                      <button
                        key={place._id}
                        type="button"
                        className="qab-search-item"
                        onClick={() => jumpTo(['student', 'faculty'].includes(role)
                          ? `/app/complaints?resource=${encodeURIComponent(place.resourceId)}`
                          : `/app/complaints?search=${encodeURIComponent(place.resourceId)}`)}
                      >
                        <Building2 size={15} aria-hidden="true" />
                        <span>{place.name}</span>
                        <small>{place.resourceId}</small>
                      </button>
                    ))}
                  </div>
                )}

                {searchResults.complaints.length > 0 && (
                  <div className="qab-search-group">
                    <span className="qab-search-heading">{t('common.complaints')}</span>
                    {searchResults.complaints.map((complaint) => (
                      <button
                        key={complaint._id}
                        type="button"
                        className="qab-search-item"
                        onClick={() => jumpTo(`/app/complaints?search=${encodeURIComponent(complaint._id.slice(-8))}`)}
                      >
                        <ClipboardCheck size={15} aria-hidden="true" />
                        <span>{complaint.title}</span>
                        <small>{complaint._id.slice(-8).toUpperCase()}</small>
                      </button>
                    ))}
                  </div>
                )}

                {searchResults.pages.length === 0
                  && searchResults.places.length === 0
                  && searchResults.complaints.length === 0 && (
                    <div className="qab-search-empty">{t('common.noResults')}</div>
                )}
              </div>
            )}
          </div>

          <span
            className={`qab-status-dot ${online ? 'qab-online' : 'qab-offline'}`}
            title={online ? 'Online' : 'Offline'}
            aria-label={online ? 'Online' : 'Offline'}
          />

          <LanguageSwitcher compact />

          <Link
            to="/app/complaints?view=notifications"
            className="qab-bell-btn"
            aria-label="Notifications"
          >
            <Bell size={17} />
            {totalUnread > 0 && <span className="qab-count-badge">{totalUnread > 99 ? '99+' : totalUnread}</span>}
          </Link>
        </div>
      </div>

      {/* Mobile Fixed Bottom Quick Access Bar */}
      <nav className="qab-mobile" aria-label="Quick navigation">
        {mobileItems.map((item) => {
          const Icon = item.icon
          if (item.isMore) {
            return (
              <button
                key={item.key}
                type="button"
                className={`qab-mobile-item ${moreOpen ? 'qab-mobile-item-active' : ''}`}
                onClick={() => setMoreOpen(true)}
                aria-expanded={moreOpen}
              >
                <span className="qab-mobile-icon-wrap">
                  <Icon size={20} />
                </span>
                <span>{item.label}</span>
              </button>
            )
          }
          if (item.center) {
            return (
              <Link
                key={item.key}
                to={item.to}
                className="qab-mobile-center"
                aria-label={item.label}
              >
                <span className="qab-mobile-center-circle">
                  <Icon size={22} />
                  {item.badge > 0 && (
                    <span className="qab-count-badge qab-count-center">
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  )}
                </span>
                <span>{item.label}</span>
              </Link>
            )
          }
          const active = isItemActive(item)
          return (
            <Link
              key={item.key}
              to={item.to}
              className={`qab-mobile-item ${active ? 'qab-mobile-item-active' : ''}`}
              aria-current={active ? 'page' : undefined}
            >
              <span className="qab-mobile-icon-wrap">
                <Icon size={20} />
                {item.badge > 0 && (
                  <span className="qab-count-badge">{item.badge > 99 ? '99+' : item.badge}</span>
                )}
              </span>
              <span>{item.label}</span>
            </Link>
          )
        })}
      </nav>

      {/* Mobile "More" Bottom Sheet */}
      {moreOpen && (
        <div className="qab-sheet-backdrop" onClick={() => setMoreOpen(false)}>
          <div
            className="qab-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="More pages"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="qab-sheet-header">
              <h2>{t('common.morePages')}</h2>
              <button
                type="button"
                className="icon-button"
                onClick={() => setMoreOpen(false)}
                aria-label="Close menu"
              >
                <X size={20} />
              </button>
            </div>
            <div className="qab-sheet-grid">
              {morePages.map((page) => {
                const Icon = page.icon
                return (
                  <Link
                    key={page.to}
                    to={page.to}
                    className="qab-sheet-link"
                    onClick={() => setMoreOpen(false)}
                  >
                    <span className="qab-sheet-icon"><Icon size={18} /></span>
                    <span>{page.label}</span>
                  </Link>
                )
              })}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
