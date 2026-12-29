import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Compass,
  DoorOpen,
  Droplets,
  FlaskConical,
  MapPin,
  RefreshCw,
  Trees,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { api, getApiError } from '../lib/api.js'

function getComplaintLevel(count) {
  if (count >= 3) return 'high'
  if (count >= 1) return 'medium'
  return 'low'
}

const LEVEL_META = {
  high: {
    label: 'High',
    badgeTone: 'danger',
    shortRange: '3+',
  },
  medium: {
    label: 'Medium',
    badgeTone: 'warning',
    shortRange: '1–2',
  },
  low: {
    label: 'Low',
    badgeTone: 'success',
    shortRange: '0',
  },
}

const RESOURCE_ICON = {
  washroom: Droplets,
  classroom: DoorOpen,
  laboratory: FlaskConical,
  facility: Trees,
}

const RESOURCE_TYPE_LABEL = {
  washroom: 'Washroom',
  classroom: 'Classroom',
  laboratory: 'Lab',
  facility: 'Facility',
}

export default function HeatmapPage() {
  const { user } = useAuth()
  const [analytics, setAnalytics] = useState(null)
  const [countMode, setCountMode] = useState('open') // 'open' | 'total'
  const [selectedId, setSelectedId] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)

  const loadHeatmap = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const { data } = await api.get('/analytics')
      const payload = data.analytics
      setAnalytics(payload)
      const blocks = (payload?.heatmap || []).filter((item) => item.type === 'block')
      setSelectedId((current) => (blocks.some((item) => item.id === current) ? current : blocks[0]?.id || ''))
    } catch (requestError) {
      setError(getApiError(requestError))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadHeatmap() }, [loadHeatmap, refreshKey])

  const blocks = useMemo(() => {
    const rawBlocks = (analytics?.heatmap || []).filter((item) => item.type === 'block')
    const buildingsById = new Map(
      (analytics?.heatmap || [])
        .filter((item) => item.type === 'building')
        .map((item) => [item.id, item]),
    )
    return rawBlocks.map((block) => {
      const count = countMode === 'open' ? (block.openComplaints ?? 0) : (block.totalComplaints ?? block.openComplaints ?? 0)
      const level = getComplaintLevel(count)
      return {
        ...block,
        buildingName: block.buildingName || buildingsById.get(block.parentId)?.name || 'SCET Campus',
        activeCount: count,
        activeLevel: level,
      }
    })
  }, [analytics, countMode])

  const summary = useMemo(() => {
    const high = blocks.filter((b) => b.activeLevel === 'high').length
    const medium = blocks.filter((b) => b.activeLevel === 'medium').length
    const low = blocks.filter((b) => b.activeLevel === 'low').length
    return { total: blocks.length, high, medium, low }
  }, [blocks])

  const selectedBlock = useMemo(
    () => blocks.find((b) => b.id === selectedId) || blocks[0] || null,
    [blocks, selectedId],
  )

  const isAssignedScope = user.role === 'supervisor' && analytics?.scope === 'assigned'
  const pageTitle = isAssignedScope ? 'Assigned block heatmap' : 'Campus heatmap'

  if (loading && !analytics) {
    return <div className="table-state" role="status">Loading campus heatmap…</div>
  }

  return (
    <div className="heatmap-page">
      <div className="dashboard-welcome heatmap-page-header">
        <div className="heatmap-title-row">
          <h1>{pageTitle}</h1>
          <Badge tone={isAssignedScope ? 'teal' : 'neutral'}>
            {isAssignedScope ? 'Assigned blocks' : 'Full campus'}
          </Badge>
        </div>
        <div className="heatmap-header-actions">
          <div className="analytics-toggle" role="group" aria-label="Complaint count window">
            <button
              type="button"
              className={countMode === 'open' ? 'analytics-toggle-active' : ''}
              onClick={() => setCountMode('open')}
            >
              Open complaints
            </button>
            <button
              type="button"
              className={countMode === 'total' ? 'analytics-toggle-active' : ''}
              onClick={() => setCountMode('total')}
            >
              Last 30 days
            </button>
          </div>
          <Button variant="outline" size="sm" onClick={() => setRefreshKey((k) => k + 1)} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'analytics-spin' : ''} /> Refresh
          </Button>
        </div>
      </div>

      {error && <div className="auth-error" role="alert">{error}</div>}

      <div className="heatmap-kpi-row">
        <Card className="kpi-card">
          <div className="kpi-card-head">
            <span className="kpi-card-label">{isAssignedScope ? 'Assigned blocks' : 'Campus blocks'}</span>
            <span className="kpi-card-icon kpi-icon-slate"><Building2 size={17} strokeWidth={2.1} /></span>
          </div>
          <div className="kpi-card-body">
            <strong className="kpi-card-value">{summary.total}</strong>
          </div>
        </Card>
        <Card className="kpi-card">
          <div className="kpi-card-head">
            <span className="kpi-card-label">High complaints (3+)</span>
            <span className="kpi-card-icon kpi-icon-danger"><AlertTriangle size={17} strokeWidth={2.1} /></span>
          </div>
          <div className="kpi-card-body">
            <strong className={`kpi-card-value ${summary.high > 0 ? 'kpi-value-danger' : ''}`}>{summary.high}</strong>
          </div>
        </Card>
        <Card className="kpi-card">
          <div className="kpi-card-head">
            <span className="kpi-card-label">Medium (1–2)</span>
            <span className="kpi-card-icon kpi-icon-warning"><AlertCircle size={17} strokeWidth={2.1} /></span>
          </div>
          <div className="kpi-card-body">
            <strong className={`kpi-card-value ${summary.medium > 0 ? 'kpi-value-warning' : ''}`}>{summary.medium}</strong>
          </div>
        </Card>
        <Card className="kpi-card">
          <div className="kpi-card-head">
            <span className="kpi-card-label">Low / clear (0)</span>
            <span className="kpi-card-icon kpi-icon-green"><CheckCircle2 size={17} strokeWidth={2.1} /></span>
          </div>
          <div className="kpi-card-body">
            <strong className="kpi-card-value kpi-value-green">{summary.low}</strong>
          </div>
        </Card>
      </div>

      {blocks.length === 0 ? (
        <Card className="heatmap-empty-card">
          <Building2 size={24} />
          <b>No blocks available</b>
          <span>{isAssignedScope ? 'Ask an administrator to assign campus blocks to your account.' : 'Add buildings and blocks under Campus resources.'}</span>
        </Card>
      ) : (
        <div className="heatmap-workspace">
          <Card className="campus-map-panel">
            <div className="campus-map-topbar">
              <div className="campus-map-heading">
                <MapPin size={16} />
                <h2>{isAssignedScope ? 'Your campus blocks' : 'College block map'}</h2>
              </div>
              <div className="campus-map-legend" aria-label="Complaint color legend">
                <span className="cml-item"><i className="cml-dot cml-red" /> High (3+)</span>
                <span className="cml-item"><i className="cml-dot cml-yellow" /> Medium (1–2)</span>
                <span className="cml-item"><i className="cml-dot cml-green" /> Low (0)</span>
              </div>
            </div>

            <div className="campus-map-canvas">
              <div className="campus-map-compass" aria-hidden="true">
                <Compass size={14} /> N
              </div>

              <div className="campus-walkway campus-walkway-h" aria-hidden="true">
                <span>Main Campus Walkway</span>
              </div>

              <div className="campus-map-blocks" role="list" aria-label="Campus blocks">
                {blocks.map((block, index) => {
                  const selected = selectedBlock?.id === block.id
                  const meta = LEVEL_META[block.activeLevel]
                  const resources = block.resources || []
                  return (
                    <button
                      key={block.id}
                      type="button"
                      role="listitem"
                      aria-pressed={selected}
                      className={`campus-block-tile cbt-${block.activeLevel} ${selected ? 'cbt-selected' : ''}`}
                      onClick={() => setSelectedId(block.id)}
                    >
                      <div className="cbt-header">
                        <span className="cbt-building">{block.buildingName}</span>
                        <span className={`cbt-count-pill cbt-pill-${block.activeLevel}`}>
                          {block.activeCount}
                        </span>
                      </div>

                      <div className="cbt-body">
                        <strong className="cbt-name">{block.name}</strong>
                        <small className="cbt-code">{block.resourceId}</small>
                      </div>

                      <div className="cbt-resources-strip" aria-hidden="true">
                        {resources.slice(0, 6).map((res) => {
                          const resCount = countMode === 'open' ? res.openComplaints : res.complaintCount
                          const resLevel = getComplaintLevel(resCount)
                          return (
                            <span
                              key={res.id}
                              className={`cbt-res-chip cbt-res-${resLevel}`}
                              title={`${res.name}: ${resCount} complaint(s)`}
                            >
                              {res.name.length > 14 ? `${res.name.slice(0, 12)}…` : res.name}
                            </span>
                          )
                        })}
                        {resources.length > 6 && (
                          <span className="cbt-res-chip cbt-res-more">+{resources.length - 6}</span>
                        )}
                      </div>

                      <div className="cbt-footer">
                        <span>{block.totalResources} resource{block.totalResources === 1 ? '' : 's'}</span>
                        <span className={`cbt-level-tag cbt-tag-${block.activeLevel}`}>
                          {meta.label}
                        </span>
                      </div>
                      <span className="cbt-zone-index" aria-hidden="true">Z{index + 1}</span>
                    </button>
                  )
                })}
              </div>

              <div className="campus-gate-marker" aria-hidden="true">
                <span>Main Gate · Entry</span>
              </div>
            </div>
          </Card>

          {selectedBlock && (
            <Card className="block-inspector-card" aria-live="polite">
              <div className="block-inspector-head">
                <div>
                  <span className="block-inspector-building">{selectedBlock.buildingName}</span>
                  <h2>{selectedBlock.name}</h2>
                  <small>{selectedBlock.resourceId}</small>
                </div>
                <Badge tone={LEVEL_META[selectedBlock.activeLevel].badgeTone} dot>
                  {LEVEL_META[selectedBlock.activeLevel].label}
                </Badge>
              </div>

              <div className="block-inspector-stats">
                <div>
                  <small>{countMode === 'open' ? 'Open complaints' : '30-day complaints'}</small>
                  <strong className={`bis-value-${selectedBlock.activeLevel}`}>{selectedBlock.activeCount}</strong>
                </div>
                <div>
                  <small>Resources</small>
                  <strong>{selectedBlock.totalResources}</strong>
                </div>
                <div>
                  <small>Pending tasks</small>
                  <strong>{selectedBlock.pendingCleaning}</strong>
                </div>
              </div>

              {((countMode === 'open' ? selectedBlock.directOpenComplaints : selectedBlock.directTotalComplaints) > 0) && (
                <div className="block-direct-alert">
                  <AlertCircle size={14} />
                  <span>
                    {countMode === 'open' ? selectedBlock.directOpenComplaints : selectedBlock.directTotalComplaints} complaint{(countMode === 'open' ? selectedBlock.directOpenComplaints : selectedBlock.directTotalComplaints) === 1 ? '' : 's'} logged directly on this block
                  </span>
                </div>
              )}

              <div className="block-resources-section">
                <div className="block-resources-head">
                  <h3>Block resources</h3>
                  <span>{selectedBlock.resources?.length || 0}</span>
                </div>

                {selectedBlock.resources && selectedBlock.resources.length > 0 ? (
                  <ul className="block-resource-list">
                    {selectedBlock.resources.map((res) => {
                      const Icon = RESOURCE_ICON[res.type] || Building2
                      const resCount = countMode === 'open' ? res.openComplaints : res.complaintCount
                      const resLevel = getComplaintLevel(resCount)
                      return (
                        <li key={res.id} className={`block-resource-row brr-${resLevel}`}>
                          <span className="brr-icon"><Icon size={15} /></span>
                          <div className="brr-info">
                            <b>{res.name}</b>
                            <small>
                              {RESOURCE_TYPE_LABEL[res.type] || res.type}
                              {res.floorName ? ` · ${res.floorName}` : ''}
                            </small>
                          </div>
                          <div className="brr-metrics">
                            <span className={`brr-complaint-pill cbt-pill-${resLevel}`}>
                              {resCount}
                            </span>
                            <small className="brr-score">
                              {res.hygieneScore == null ? '—' : `${res.hygieneScore}%`}
                            </small>
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                ) : (
                  <p className="block-resources-empty">No resources assigned inside this block.</p>
                )}
              </div>

              <div className="block-inspector-actions">
                <Link className="button button-primary button-sm" to="/app/complaints">
                  View complaints <ArrowRight size={14} />
                </Link>
                {user.role === 'admin' && (
                  <Link className="button button-outline button-sm" to="/app/resources">
                    Manage resources
                  </Link>
                )}
              </div>
            </Card>
          )}
        </div>
      )}

      {blocks.length > 0 && (
        <div className="heatmap-block-strip">
          {blocks.map((block) => {
            const selected = selectedBlock?.id === block.id
            return (
              <button
                key={block.id}
                type="button"
                className={`hbs-chip ${selected ? 'hbs-chip-active' : ''}`}
                onClick={() => setSelectedId(block.id)}
              >
                <i className={`cml-dot cml-${block.activeLevel}`} />
                <span>{block.name}</span>
                <b>{block.activeCount}</b>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
