import { useCallback, useEffect, useState } from 'react'
import { Activity, ArrowRight, Flame, RefreshCw, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import { api, getApiError } from '../lib/api.js'

const activeTaskStatuses = ['scheduled', 'pending', 'in-progress', 'pending-verification', 're-clean-required']

function titleCase(value) {
  return value.replace(/-/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
}

export default function SmartToolsPage() {
  const [hotspots, setHotspots] = useState([])
  const [tasks, setTasks] = useState([])
  const [hotspotError, setHotspotError] = useState('')
  const [taskError, setTaskError] = useState('')
  const [loading, setLoading] = useState(true)
  const [refreshKey, setRefreshKey] = useState(0)

  const loadData = useCallback(async () => {
    setLoading(true)
    setHotspotError('')
    setTaskError('')
    const [hotspotResult, ...taskResults] = await Promise.allSettled([
      api.get('/analytics/hotspots', { params: { limit: 10 } }),
      ...activeTaskStatuses.map((status) => api.get('/tasks', { params: { limit: 100, status } })),
    ])
    if (hotspotResult.status === 'fulfilled') setHotspots(hotspotResult.value.data.hotspots)
    else setHotspotError(getApiError(hotspotResult.reason))
    const failedTaskResult = taskResults.find((result) => result.status === 'rejected')
    if (failedTaskResult) setTaskError(getApiError(failedTaskResult.reason))
    else {
      setTasks(taskResults.flatMap((result) => result.value.data.tasks)
        .sort((left, right) => right.priorityScore - left.priorityScore)
        .slice(0, 8))
    }
    setLoading(false)
  }, [])

  useEffect(() => { loadData() }, [loadData, refreshKey])

  return (
    <div className="smart-tools-page">
      <div className="dashboard-welcome">
        <div><h1>Hotspots &amp; priorities</h1></div>
        <Button variant="outline" onClick={() => setRefreshKey((current) => current + 1)} disabled={loading}><RefreshCw size={15} /> Refresh</Button>
      </div>

      <div className="smart-tools-grid">
        <Card className="smart-tool-card">
          <div className="smart-tool-heading"><span className="smart-tool-icon smart-hotspot-icon"><Flame size={18} /></span><div><h2>Complaint hotspots</h2></div><Badge tone="success" dot>30 days</Badge></div>
          {hotspotError && <div className="auth-error" role="alert">{hotspotError}</div>}
          {loading && <div className="table-state" role="status">Loading hotspots…</div>}
          {!loading && !hotspotError && hotspots.length === 0 && <div className="smart-tool-empty"><Activity size={19} /><p>No qualifying reports in the last 30 days.</p></div>}
          {!loading && !hotspotError && hotspots.length > 0 && (
            <div className="hotspot-list">
              {hotspots.map((item, index) => (
                <article className="hotspot-row" key={item.resource.id}>
                  <span className="hotspot-rank">{String(index + 1).padStart(2, '0')}</span>
                  <div className="hotspot-location"><b>{item.resource.name}</b><small>{item.resource.resourceId}{item.resource.parent ? ` · ${item.resource.parent.name}` : ''}</small><div className="hotspot-categories">{item.categories.slice(0, 3).map((category) => <span key={category.category}>{titleCase(category.category)} · {category.count}</span>)}</div></div>
                  <div className="hotspot-count"><b>{item.totalReports}</b><small>{item.openReports} open</small></div>
                </article>
              ))}
            </div>
          )}
        </Card>

        <Card className="smart-tool-card">
          <div className="smart-tool-heading"><span className="smart-tool-icon smart-priority-icon"><ShieldCheck size={18} /></span><div><h2>Cleaning priorities</h2></div><Badge tone="neutral">Active</Badge></div>
          {taskError && <div className="auth-error" role="alert">{taskError}</div>}
          {loading && <div className="table-state" role="status">Loading scheduled tasks…</div>}
          {!loading && !taskError && tasks.length === 0 && <div className="smart-tool-empty"><ShieldCheck size={19} /><p>No active tasks are available in your authorized campus scope.</p></div>}
          {!loading && !taskError && tasks.length > 0 && (
            <div className="priority-list">
              {tasks.map((task) => (
                <article className="priority-row" key={task.id}>
                  <div className="priority-row-title"><span><b>{task.resource?.name || task.title}</b><small>{task.resource?.resourceId || 'Campus resource'} · {new Date(task.scheduledAt).toLocaleDateString()}</small></span><Badge tone={task.priorityScore >= 70 ? 'warning' : 'success'}>{task.priorityScore}/100</Badge></div>
                  <div className="priority-factors"><span>Usage <b>{task.priorityFactors.usage}</b></span><span>Complaints <b>{task.priorityFactors.complaints}</b></span><span>Delay <b>{task.priorityFactors.delay}</b></span></div>
                </article>
              ))}
            </div>
          )}
          <div className="priority-formula"><b>Priority formula</b><span>Usage 40% + active complaints 35% + task delay 25%. Each input is normalized and the total is capped at 100.</span></div>
          <Link className="smart-tool-link" to="/app/tasks">Open cleaning task workspace <ArrowRight size={15} /></Link>
        </Card>
      </div>
    </div>
  )
}
