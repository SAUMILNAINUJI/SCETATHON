import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CheckCircle2, Clock3, MapPin, Play, RotateCcw } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import Badge from '../ui/Badge.jsx'
import Button from '../ui/Button.jsx'
import Card from '../ui/Card.jsx'
import Modal from '../ui/Modal.jsx'
import { api, getApiError } from '../../lib/api.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { loadUserCache, saveUserCache } from '../../lib/offlineDb.js'

const WorkerTaskDialog = lazy(() => import('./WorkerTaskDialog.jsx'))
const ResourceQrScanner = lazy(() => import('./ResourceQrScanner.jsx'))

const TODO_STATUSES = ['scheduled', 'pending', 'in-progress', 'pending-verification']

function isSameLocalDay(dateValue, reference) {
  if (!dateValue) return false
  const date = new Date(dateValue)
  return date.getFullYear() === reference.getFullYear()
    && date.getMonth() === reference.getMonth()
    && date.getDate() === reference.getDate()
}

function getWorkerPriority(task) {
  if (task.isOverdue || task.priorityScore >= 70) {
    return { label: 'URGENT', tone: 'danger', rank: 0 }
  }
  if (task.priorityScore >= 40) {
    return { label: 'NEXT', tone: 'warning', rank: 1 }
  }
  return { label: 'LATER', tone: 'success', rank: 2 }
}

function formatFloorBlock(location) {
  if (!location) return ''
  const parts = [location.floor, location.block].filter(Boolean)
  return parts.join(' · ')
}

function formatDueTime(dateValue) {
  if (!dateValue) return ''
  const date = new Date(dateValue)
  const now = new Date()
  if (isSameLocalDay(date, now)) {
    return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  }
  return date.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

function extractScannedCode(value) {
  if (typeof value !== 'string') return ''
  const trimmed = value.trim()
  if (trimmed.startsWith('ISWACHH:')) return trimmed.slice('ISWACHH:'.length)
  try {
    const parsed = new URL(trimmed)
    const match = /\/r\/([A-Z0-9-]{2,64})/i.exec(parsed.pathname)
    if (match) return match[1].toUpperCase()
  } catch {
    const match = /(?:^|\/)r\/([A-Z0-9-]{2,64})/i.exec(trimmed)
    if (match) return match[1].toUpperCase()
  }
  return trimmed.toUpperCase()
}

function ProgressRing({ done, total }) {
  const { t } = useTranslation()
  const radius = 38
  const circumference = 2 * Math.PI * radius
  const ratio = total > 0 ? Math.min(1, done / total) : 0
  const dashOffset = circumference * (1 - ratio)

  return (
    <div className="worker-progress-banner page-header-band">
      <div className="page-header-band-circles" aria-hidden="true">
        <span className="phb-circle phb-circle-one" />
        <span className="phb-circle phb-circle-two" />
      </div>
      <div className="worker-ring-wrap" aria-hidden="true">
        <svg viewBox="0 0 96 96" className="worker-ring-svg">
          <circle cx="48" cy="48" r={radius} className="worker-ring-track" />
          <circle
            cx="48"
            cy="48"
            r={radius}
            className="worker-ring-fill"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
          />
        </svg>
        <span className="worker-ring-value">{Math.round(ratio * 100)}%</span>
      </div>
      <div className="worker-progress-copy">
        <span className="section-kicker">{t('worker.today')}</span>
        <h1>{t('worker.doneToday', { done, total })}</h1>
        <p>{total === 0 ? t('worker.emptyTodo') : done >= total ? t('status.completed') : t('worker.urgent')}</p>
      </div>
    </div>
  )
}

export default function WorkerTasksView() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const [tasks, setTasks] = useState([])
  const [lastUpdated, setLastUpdated] = useState('')
  const [tab, setTab] = useState('todo')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [activeTask, setActiveTask] = useState(null)
  const [showQuickScanner, setShowQuickScanner] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    const tabParam = searchParams.get('tab')
    const scanParam = searchParams.get('scan')
    if (tabParam && ['todo', 'done', 'sent-back'].includes(tabParam)) {
      setTab(tabParam)
    }
    if (scanParam === '1') {
      setShowQuickScanner(true)
    }
    if (tabParam || scanParam === '1') {
      const next = new URLSearchParams(searchParams)
      next.delete('tab')
      next.delete('scan')
      setSearchParams(next, { replace: true })
    }
  }, [searchParams, setSearchParams])

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    api.get('/tasks', { params: { page: 1, limit: 100 } })
      .then(({ data }) => {
        if (!active) return
        const list = data.tasks || []
        setTasks(list)
        const nowIso = new Date().toISOString()
        setLastUpdated(nowIso)
        if (user?.id) saveUserCache(user.id, 'worker-tasks', list).catch(() => {})
      })
      .catch(async (requestError) => {
        if (!active) return
        const cached = user?.id ? await loadUserCache(user.id, 'worker-tasks').catch(() => null) : null
        if (cached?.data) {
          setTasks(cached.data)
          setLastUpdated(cached.updatedAt)
        } else {
          setError(getApiError(requestError))
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [refreshKey, user?.id])

  const todayStats = useMemo(() => {
    const now = new Date()
    const todayTasks = tasks.filter((task) => task.status !== 'cancelled' && isSameLocalDay(task.scheduledAt, now))
    const done = todayTasks.filter((task) => task.status === 'completed').length
    return { done, total: todayTasks.length }
  }, [tasks])

  const buckets = useMemo(() => {
    const todo = tasks
      .filter((task) => TODO_STATUSES.includes(task.status))
      .sort((a, b) => {
        const rankDiff = getWorkerPriority(a).rank - getWorkerPriority(b).rank
        if (rankDiff !== 0) return rankDiff
        const scoreDiff = (b.priorityScore || 0) - (a.priorityScore || 0)
        if (scoreDiff !== 0) return scoreDiff
        return new Date(a.scheduledAt) - new Date(b.scheduledAt)
      })
    const done = tasks
      .filter((task) => task.status === 'completed')
      .sort((a, b) => new Date(b.completedAt || b.updatedAt || b.scheduledAt) - new Date(a.completedAt || a.updatedAt || a.scheduledAt))
    const sentBack = tasks
      .filter((task) => task.status === 're-clean-required')
      .sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt))
    return { todo, done, sentBack }
  }, [tasks])

  const visibleTasks = tab === 'done' ? buckets.done : tab === 'sent-back' ? buckets.sentBack : buckets.todo

  function handleQuickScan(decodedText) {
    setShowQuickScanner(false)
    const code = extractScannedCode(decodedText)
    const match = tasks.find((task) => task.resource?.resourceId === code && task.status !== 'completed' && task.status !== 'cancelled')
    if (match) {
      setActiveTask(match)
    } else {
      toast.error('No open task found for that QR code.')
    }
  }

  return (
    <div className="worker-simple-page">
      <ProgressRing done={todayStats.done} total={todayStats.total} />

      {lastUpdated && (
        <p className="offline-last-updated">
          Last updated: {new Date(lastUpdated).toLocaleString()}
        </p>
      )}

      <div className="worker-tabs" role="tablist" aria-label="Task tabs">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'todo'}
          className={`worker-tab ${tab === 'todo' ? 'worker-tab-active' : ''}`}
          onClick={() => setTab('todo')}
        >
          {t('nav.todo')} <span className="worker-tab-count">{buckets.todo.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'done'}
          className={`worker-tab ${tab === 'done' ? 'worker-tab-active' : ''}`}
          onClick={() => setTab('done')}
        >
          {t('nav.done')} <span className="worker-tab-count">{buckets.done.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'sent-back'}
          className={`worker-tab ${tab === 'sent-back' ? 'worker-tab-active' : ''}`}
          onClick={() => setTab('sent-back')}
        >
          {t('nav.sentBack')} <span className="worker-tab-count">{buckets.sentBack.length}</span>
        </button>
      </div>

      {error && (
        <div className="auth-error admin-inline-error" role="alert">
          {error}
          <button type="button" onClick={() => setRefreshKey((key) => key + 1)}>Retry</button>
        </div>
      )}

      {loading ? (
        <Card><div className="table-state" role="status">Loading your tasks…</div></Card>
      ) : visibleTasks.length === 0 ? (
        <Card className="worker-empty-card">
          <CheckCircle2 size={28} />
          <b>
            {tab === 'todo' ? 'Nothing left to do' : tab === 'done' ? 'No completed tasks yet' : 'No sent back tasks'}
          </b>
          <p>
            {tab === 'todo'
              ? 'New assigned tasks will appear here.'
              : tab === 'done'
                ? 'Approved tasks will appear here.'
                : 'Tasks needing another clean will appear here.'}
          </p>
        </Card>
      ) : (
        <div className="worker-task-grid">
          {visibleTasks.map((task) => {
            const isDone = task.status === 'completed'
            const isSentBack = task.status === 're-clean-required'
            const priority = getWorkerPriority(task)
            const floorBlock = formatFloorBlock(task.resource?.location)
            const placeName = task.resource?.name || task.title
            const reason = task.latestSubmission?.rejectionReason || task.latestSubmission?.reCleanReason

            return (
              <article
                key={task.id}
                className={`worker-simple-card ${!isDone ? `worker-card-${priority.label.toLowerCase()}` : 'worker-card-done'}`}
              >
                <div className="worker-simple-card-top">
                  <div className="worker-simple-badges">
                    {!isDone && <Badge tone={priority.tone}>{t(`worker.${priority.label.toLowerCase()}`)}</Badge>}
                    {task.complaint && <Badge tone="warning">{t('worker.complaintTag')}</Badge>}
                    {isDone && <Badge tone="success">{t('nav.done')}</Badge>}
                  </div>
                  <span className="worker-simple-due">
                    <Clock3 size={13} />
                    {isDone ? formatDueTime(task.completedAt || task.scheduledAt) : formatDueTime(task.scheduledAt)}
                  </span>
                </div>

                <h2 className="worker-simple-place">{placeName}</h2>
                {floorBlock && (
                  <p className="worker-simple-location">
                    <MapPin size={14} /> {floorBlock}
                  </p>
                )}

                {isSentBack && reason && (
                  <p className="worker-sentback-note">
                    <RotateCcw size={13} /> {reason}
                  </p>
                )}

                {!isDone && (
                  <Button
                    size="lg"
                    className="worker-start-btn"
                    onClick={() => setActiveTask(task)}
                  >
                    <Play size={16} />
                    {task.status === 'in-progress' ? t('worker.continue') : task.status === 'pending-verification' ? t('worker.view') : t('worker.start')}
                  </Button>
                )}
              </article>
            )
          })}
        </div>
      )}

      {activeTask && (
        <Suspense fallback={<div className="table-state" role="status">Loading task…</div>}>
          <WorkerTaskDialog
            open
            task={activeTask}
            onClose={() => setActiveTask(null)}
            onSaved={() => setRefreshKey((key) => key + 1)}
          />
        </Suspense>
      )}

      <Modal
        open={showQuickScanner}
        onClose={() => setShowQuickScanner(false)}
        title="Scan task QR code"
        className="admin-modal"
      >
        <Suspense fallback={<div className="table-state" role="status">Loading camera scanner…</div>}>
          <ResourceQrScanner
            onScan={handleQuickScan}
            onClose={() => setShowQuickScanner(false)}
          />
        </Suspense>
      </Modal>
    </div>
  )
}
