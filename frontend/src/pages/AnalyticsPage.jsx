import { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  ArrowDownToLine,
  BarChart3,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Droplets,
  FileSpreadsheet,
  FileText,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react'
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import SelectField from '../components/ui/SelectField.jsx'
import { api, getApiError } from '../lib/api.js'

const reportOptions = [
  ['daily-cleaning', 'Daily cleaning report'],
  ['monthly-cleaning', 'Monthly cleaning report'],
  ['worker-performance', 'Worker performance'],
  ['contractor-performance', 'Contractor performance'],
  ['complaint-reports', 'Complaint reports'],
  ['resource-hygiene', 'Resource hygiene'],
]

const issueLabels = {
  'dirty-washroom': 'Dirty washroom',
  'water-leakage': 'Water leakage',
  'overflowing-dustbin': 'Overflowing dustbin',
  'bad-smell': 'Bad smell',
  'unclean-classroom': 'Unclean classroom',
  'broken-sanitation-facilities': 'Broken sanitation facilities',
  'other-hygiene-issues': 'Other hygiene issues',
}

function scoreTone(score) {
  if (score == null) return 'unavailable'
  if (score >= 80) return 'green'
  if (score >= 50) return 'yellow'
  return 'red'
}

function displayScore(score) {
  return score == null ? 'Unavailable' : `${score}%`
}

function Metric({ icon: Icon, label, value, caption, tone = 'green' }) {
  return (
    <Card className={`analytics-metric analytics-metric-${tone}`}>
      <div className="analytics-metric-top">
        <span><Icon size={17} /></span>
        <small>{caption}</small>
      </div>
      <p>{label}</p>
      <strong>{value}</strong>
    </Card>
  )
}

function ScoreBadge({ score }) {
  const tone = scoreTone(score)
  return <span className={`hygiene-score hygiene-score-${tone}`}>{displayScore(score)}</span>
}

function HeatmapTile({ node, selected, onSelect }) {
  const tone = scoreTone(node.hygieneScore)
  return (
    <button
      className={`heatmap-tile heatmap-tile-${tone} ${selected ? 'heatmap-tile-selected' : ''}`}
      type="button"
      aria-pressed={selected}
      onClick={() => onSelect(node.id)}
    >
      <span className="heatmap-tile-icon"><Building2 size={17} /></span>
      <span className="heatmap-tile-copy">
        <b>{node.name}</b>
        <small>{node.resourceId} · {node.type}</small>
      </span>
      <span className="heatmap-tile-score">{displayScore(node.hygieneScore)}</span>
    </button>
  )
}

function PerformanceTable({ title, rows, emptyMessage }) {
  return (
    <Card className="analytics-panel analytics-performance-panel">
      <div className="analytics-panel-heading">
        <div><span className="panel-eyebrow">LAST 30 DAYS</span><h2>{title}</h2></div>
        <UsersIcon />
      </div>
      <div className="analytics-table-scroll">
        <table className="analytics-table">
          <thead><tr><th>Name</th><th>Tasks</th><th>Completion</th><th>Verified score</th></tr></thead>
          <tbody>
            {rows.slice(0, 8).map((row) => (
              <tr key={row.id}>
                <td><b>{row.name}</b><small>{row.employeeId || 'Campus team'}</small></td>
                <td>{row.completedTasks}/{row.taskCount}</td>
                <td>{row.completionPercent == null ? '—' : `${row.completionPercent}%`}</td>
                <td><ScoreBadge score={row.averageHygieneScore} /></td>
              </tr>
            ))}
            {!rows.length && <tr><td className="analytics-table-empty" colSpan="4">{emptyMessage}</td></tr>}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

function UsersIcon() {
  return <Activity className="analytics-heading-icon" size={17} />
}

function reportError(error) {
  const payload = error.response?.data
  if (payload instanceof Blob) {
    return payload.text().then((text) => {
      try {
        return JSON.parse(text).message || 'Report download failed.'
      } catch {
        return 'Report download failed. Please try again.'
      }
    })
  }
  return Promise.resolve(getApiError(error))
}

export default function AnalyticsPage() {
  const [analytics, setAnalytics] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [trendMode, setTrendMode] = useState('daily')
  const [selectedNodeId, setSelectedNodeId] = useState('')
  const [reportType, setReportType] = useState('daily-cleaning')
  const [reportDate, setReportDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [reportMonth, setReportMonth] = useState(() => new Date().toISOString().slice(0, 7))
  const [reportFormat, setReportFormat] = useState('pdf')
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    api.get('/analytics')
      .then(({ data }) => {
        if (active) {
          setAnalytics(data.analytics)
          setSelectedNodeId((current) => data.analytics.heatmap.some((node) => node.id === current)
            ? current
            : data.analytics.heatmap[0]?.id || '')
        }
      })
      .catch((requestError) => { if (active) setError(getApiError(requestError)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [reloadKey])

  const selectedNode = useMemo(
    () => analytics?.heatmap.find((node) => node.id === selectedNodeId) || null,
    [analytics, selectedNodeId],
  )
  const buildings = analytics?.heatmap.filter((node) => node.type === 'building') || []
  const visibleBuildingIds = new Set(buildings.map((node) => node.id))
  const standaloneNodes = analytics?.heatmap.filter((node) => node.type === 'block' && !visibleBuildingIds.has(node.parentId)) || []
  const trendData = trendMode === 'daily' ? analytics?.dailyTrend || [] : analytics?.monthlyTrend || []
  const monthlyReport = ['monthly-cleaning', 'complaint-reports'].includes(reportType)
  const dailyReport = reportType === 'daily-cleaning'

  async function downloadReport(event) {
    event.preventDefault()
    setExporting(true)
    setExportError('')
    try {
      const { data } = await api.get(`/analytics/reports/${reportType}`, {
        params: {
          format: reportFormat,
          ...(dailyReport ? { date: reportDate } : {}),
          ...(monthlyReport ? { month: reportMonth } : {}),
        },
        responseType: 'blob',
      })
      const url = URL.createObjectURL(data)
      const link = document.createElement('a')
      link.href = url
      link.download = `${reportType}-${dailyReport ? reportDate : monthlyReport ? reportMonth : 'last-30-days'}.${reportFormat}`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (requestError) {
      setExportError(await reportError(requestError))
    } finally {
      setExporting(false)
    }
  }

  if (loading && !analytics) return <div className="table-state" role="status">Loading campus analytics…</div>
  if (error && !analytics) {
    return (
      <div className="analytics-page">
        <div className="dashboard-welcome"><div><span className="section-kicker">CAMPUS INTELLIGENCE</span><h1>Reports & analytics</h1></div></div>
        <div className="auth-error" role="alert">{error}</div>
        <Button variant="outline" onClick={() => setReloadKey((key) => key + 1)}>Try again</Button>
      </div>
    )
  }
  if (!analytics) return null

  const { metrics } = analytics
  const scoreCount = metrics.resourcesWithScore
  const selectedChildren = analytics.heatmap.filter((node) => node.parentId === selectedNode?.id)
  const scoreHistoryAvailable = selectedNode?.historicalPerformance.some((entry) => (
    entry.hygieneScore != null || entry.completed > 0 || entry.openComplaints > 0
  ))

  return (
    <div className="analytics-page">
      <div className="dashboard-welcome analytics-welcome">
        <div>
          <span className="section-kicker">CAMPUS INTELLIGENCE</span>
          <h1>Reports & analytics</h1>
          <p>Evidence-led cleaning performance, hygiene scores, and campus block activity.</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => setReloadKey((key) => key + 1)} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'analytics-spin' : ''} /> Refresh data
        </Button>
      </div>
      {error && <div className="auth-error" role="alert">{error}</div>}
      <div className="analytics-live-note"><span /> MongoDB snapshot · Last 30 days · Refreshed {new Date(analytics.generatedAt).toLocaleTimeString()}</div>

      <div className="analytics-metric-grid">
        <Metric icon={CheckCircle2} label="Cleaning completion" value={metrics.completionPercent == null ? '—' : `${metrics.completionPercent}%`} caption="30-day scheduled tasks" />
        <Metric icon={CalendarDays} label="Scheduled vs completed" value={`${metrics.scheduledTasks} / ${metrics.completedTasks}`} caption="Scheduled / completed" tone="teal" />
        <Metric icon={AlertTriangle} label="Overdue cleaning" value={metrics.overdueTasks} caption="Active tasks past schedule" tone={metrics.overdueTasks ? 'amber' : 'green'} />
        <Metric icon={Clock3} label="Complaint resolution" value={metrics.averageComplaintResolutionHours == null ? '—' : `${metrics.averageComplaintResolutionHours}h`} caption="Average · resolved reports" tone="blue" />
        <Metric icon={Droplets} label="Resource hygiene" value={metrics.averageHygieneScore == null ? '—' : `${metrics.averageHygieneScore}%`} caption={`${scoreCount} of ${metrics.totalResources} scored`} tone={scoreTone(metrics.averageHygieneScore)} />
      </div>

      <div className="analytics-main-grid">
        <Card className="analytics-panel analytics-trend-panel">
          <div className="analytics-panel-heading">
            <div><span className="panel-eyebrow">TASK VOLUME</span><h2>Scheduled vs completed</h2></div>
            <div className="analytics-toggle" role="group" aria-label="Trend interval">
              <button type="button" className={trendMode === 'daily' ? 'analytics-toggle-active' : ''} onClick={() => setTrendMode('daily')}>Daily</button>
              <button type="button" className={trendMode === 'monthly' ? 'analytics-toggle-active' : ''} onClick={() => setTrendMode('monthly')}>Monthly</button>
            </div>
          </div>
          <p className="analytics-panel-copy">{trendMode === 'daily' ? '14-day' : '12-month'} campus task activity from scheduled and verified cleaning records.</p>
          <div className="analytics-chart analytics-chart-tall">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={trendData} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                <CartesianGrid stroke="#edf1ef" vertical={false} />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#8a978f', fontSize: 10 }} />
                <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: '#9aa59d', fontSize: 9 }} />
                <Tooltip contentStyle={{ border: '1px solid #e8efeb', borderRadius: 10, fontSize: 11 }} />
                <Legend wrapperStyle={{ fontSize: 10, paddingTop: 9 }} />
                <Bar dataKey="scheduled" name="Scheduled" fill="#9ad6b6" radius={[4, 4, 0, 0]} maxBarSize={24} />
                <Bar dataKey="completed" name="Completed" fill="#0c8b61" radius={[4, 4, 0, 0]} maxBarSize={24} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="analytics-panel analytics-issues-panel">
          <div className="analytics-panel-heading">
            <div><span className="panel-eyebrow">CAMPUS REPORTS</span><h2>Frequently reported issues</h2></div>
            <AlertTriangle className="analytics-heading-icon" size={17} />
          </div>
          <p className="analytics-panel-copy">Reports created in the last 30 days, including linked reporter submissions.</p>
          {analytics.issueFrequency.length ? (
            <div className="analytics-issue-list">
              {analytics.issueFrequency.slice(0, 6).map((issue) => (
                <div className="analytics-issue-row" key={issue.category}>
                  <span>{issueLabels[issue.category] || issue.category}</span>
                  <div className="analytics-issue-track"><i style={{ width: `${Math.max(6, issue.count * 100 / analytics.issueFrequency[0].count)}%` }} /></div>
                  <b>{issue.count}</b>
                </div>
              ))}
            </div>
          ) : <p className="analytics-empty">No complaints were submitted during this period.</p>}
          <div className="analytics-issue-foot"><Activity size={14} /> {metrics.totalComplaints} reports recorded this month</div>
        </Card>
      </div>

      <div className="analytics-performance-grid">
        <PerformanceTable title="Worker performance" rows={analytics.workerPerformance} emptyMessage="Assigned worker activity will appear here." />
        <PerformanceTable title="Contractor performance" rows={analytics.contractorPerformance} emptyMessage="Contractor task activity will appear here." />
      </div>

      <Card className="analytics-panel analytics-heatmap-panel">
        <div className="analytics-panel-heading">
          <div><span className="panel-eyebrow">CAMPUS HYGIENE MAP</span><h2>Block-by-block cleanliness</h2></div>
          <Badge tone="neutral"><Building2 size={12} /> {analytics.heatmap.length} areas</Badge>
        </div>
        <p className="analytics-panel-copy">Choose a building or block to inspect resource counts, work progress, complaints, and recent verified hygiene scores.</p>
        <div className="heatmap-legend" aria-label="Hygiene score legend">
          <span><i className="heatmap-dot heatmap-dot-green" /> 80–100 healthy</span>
          <span><i className="heatmap-dot heatmap-dot-yellow" /> 50–79 attention</span>
          <span><i className="heatmap-dot heatmap-dot-red" /> Below 50 priority</span>
          <span><i className="heatmap-dot heatmap-dot-unavailable" /> Unavailable</span>
        </div>
        {analytics.heatmap.length ? (
          <div className="analytics-heatmap-layout">
            <div className="heatmap-groups">
              {buildings.map((building) => {
                const blocks = analytics.heatmap.filter((node) => node.parentId === building.id)
                return (
                  <section className="heatmap-building" key={building.id}>
                    <div className="heatmap-building-heading">
                      <HeatmapTile node={building} selected={selectedNodeId === building.id} onSelect={setSelectedNodeId} />
                      <span>{blocks.length} block{blocks.length === 1 ? '' : 's'}</span>
                    </div>
                    {blocks.length > 0 && <div className="heatmap-block-grid">{blocks.map((node) => (
                      <HeatmapTile key={node.id} node={node} selected={selectedNodeId === node.id} onSelect={setSelectedNodeId} />
                    ))}</div>}
                  </section>
                )
              })}
              {standaloneNodes.length > 0 && (
                <section className="heatmap-building">
                  <div className="heatmap-building-heading"><h3>Assigned campus areas</h3></div>
                  <div className="heatmap-block-grid">{standaloneNodes.map((node) => (
                    <HeatmapTile key={node.id} node={node} selected={selectedNodeId === node.id} onSelect={setSelectedNodeId} />
                  ))}</div>
                </section>
              )}
              {analytics.heatmap.length === 0 && <p className="analytics-empty">Add campus buildings and blocks to view the hygiene heatmap.</p>}
            </div>
            {selectedNode && (
              <section className="heatmap-detail" aria-live="polite">
                <div className="heatmap-detail-heading">
                  <div><span className="panel-eyebrow">{selectedNode.type} · {selectedNode.resourceId}</span><h3>{selectedNode.name}</h3></div>
                  <ScoreBadge score={selectedNode.hygieneScore} />
                </div>
                <div className="heatmap-metrics">
                  <span><b>{selectedNode.totalResources}</b><small>Total resources</small></span>
                  <span><b>{selectedNode.completedCleaning}</b><small>Completed cleaning</small></span>
                  <span><b>{selectedNode.pendingCleaning}</b><small>Pending cleaning</small></span>
                  <span><b>{selectedNode.openComplaints}</b><small>Open complaints</small></span>
                </div>
                {selectedChildren.length > 0 && (
                  <div className="heatmap-child-list">
                    <b>Included blocks</b>
                    {selectedChildren.map((child) => <button key={child.id} type="button" onClick={() => setSelectedNodeId(child.id)}>{child.name}<ScoreBadge score={child.hygieneScore} /></button>)}
                  </div>
                )}
                <div className="heatmap-history-heading"><TrendingUp size={15} /><b>Historical performance</b><small>Last 7 days</small></div>
                {scoreHistoryAvailable ? (
                  <div className="analytics-chart heatmap-history-chart">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={selectedNode.historicalPerformance} margin={{ top: 8, right: 0, left: -20, bottom: 0 }}>
                        <CartesianGrid stroke="#edf1ef" vertical={false} />
                        <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fill: '#8a978f', fontSize: 8 }} tickFormatter={(value) => new Date(`${value}T00:00:00Z`).toLocaleDateString(undefined, { weekday: 'short', timeZone: 'UTC' })} />
                        <YAxis yAxisId="score" domain={[0, 100]} axisLine={false} tickLine={false} tick={{ fill: '#9aa59d', fontSize: 8 }} />
                        <YAxis yAxisId="activity" orientation="right" allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: '#9aa59d', fontSize: 8 }} />
                        <Tooltip contentStyle={{ border: '1px solid #e8efeb', borderRadius: 10, fontSize: 10 }} />
                        <Area yAxisId="score" dataKey="hygieneScore" name="Verified hygiene" stroke="#0c8b61" fill="#0c8b6118" connectNulls />
                        <Bar yAxisId="activity" dataKey="completed" name="Completed tasks" fill="#79bd9a" radius={[3, 3, 0, 0]} maxBarSize={16} />
                        <Line yAxisId="activity" dataKey="openComplaints" name="Open complaints" stroke="#d79e45" strokeWidth={2} />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                ) : <p className="analytics-empty heatmap-history-empty">No cleaning or complaint history is available for this area in the past week.</p>}
                <div className="heatmap-detail-legend"><span>Verified hygiene</span><span>Completed tasks</span><span>Open complaints</span></div>
              </section>
            )}
          </div>
        ) : <p className="analytics-empty">No building or block resources are available in your assigned campus areas.</p>}
      </Card>

      <Card className="analytics-panel analytics-resource-panel">
        <div className="analytics-panel-heading">
          <div><span className="panel-eyebrow">RESOURCE BREAKDOWN</span><h2>Resource-wise hygiene score</h2></div>
          <Droplets className="analytics-heading-icon" size={17} />
        </div>
        <p className="analytics-panel-copy">Scores are based on the previous 30 days. Resources without verified ratings are shown as unavailable.</p>
        <div className="analytics-table-scroll">
          <table className="analytics-table">
            <thead><tr><th>Campus resource</th><th>Type</th><th>Scheduled</th><th>Completed</th><th>Complaints</th><th>Verified rating</th><th>Hygiene</th></tr></thead>
            <tbody>
              {analytics.resourceHygiene.slice(0, 50).map((resource) => (
                <tr key={resource.resourceId}>
                  <td><b>{resource.name}</b><small>{resource.resourceId}</small></td>
                  <td>{resource.type}</td>
                  <td>{resource.totalScheduled}</td>
                  <td>{resource.completedCleaning}</td>
                  <td>{resource.complaintCount}</td>
                  <td>{resource.averageVerifiedRating == null ? '—' : `${resource.averageVerifiedRating}%`}</td>
                  <td><ScoreBadge score={resource.hygieneScore} /></td>
                </tr>
              ))}
              {!analytics.resourceHygiene.length && <tr><td className="analytics-table-empty" colSpan="7">Leaf-level campus resources will appear after they are added.</td></tr>}
            </tbody>
          </table>
        </div>
        {analytics.resourceHygiene.length > 50 && <p className="analytics-table-note">Showing the 50 highest-scoring or unavailable resources.</p>}
      </Card>

      <Card className="analytics-formula-card">
        <div className="analytics-formula-icon"><ShieldCheck size={18} /></div>
        <div>
          <span className="panel-eyebrow">TRANSPARENT RULE-BASED SCORE</span>
          <h2>How hygiene is calculated</h2>
          <p><b>Score = completion (40 points) + verified hygiene rating (40 points) + complaint history (20 points).</b> Completion is the verified completed-task share of scheduled tasks; verified rating is the average supervisor-verified numeric cleaning rating; complaint points decrease with up to five reports in the last 30 days.</p>
          <p>Scores: green 80–100, yellow 50–79, red below 50. A resource without scheduled tasks or a verified numeric rating is <b>unavailable</b>, not zero. Campus averages include only resources with a calculable score.</p>
        </div>
      </Card>

      <Card className="analytics-panel analytics-report-panel">
        <div className="analytics-panel-heading">
          <div><span className="panel-eyebrow">DOWNLOAD CENTER</span><h2>Export campus reports</h2></div>
          <ArrowDownToLine className="analytics-heading-icon" size={18} />
        </div>
        <p className="analytics-panel-copy">Download database-backed operational reports in PDF or Excel format.</p>
        <form className="analytics-report-form" onSubmit={downloadReport}>
          <SelectField label="Report type" value={reportType} onChange={(event) => setReportType(event.target.value)}>
            {reportOptions.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
          </SelectField>
          {dailyReport && <label className="field"><span className="field-label">Report date</span><input className="input" type="date" value={reportDate} onChange={(event) => setReportDate(event.target.value)} required /></label>}
          {monthlyReport && <label className="field"><span className="field-label">Report month</span><input className="input" type="month" value={reportMonth} onChange={(event) => setReportMonth(event.target.value)} required /></label>}
          <SelectField label="File format" value={reportFormat} onChange={(event) => setReportFormat(event.target.value)}>
            <option value="pdf">PDF document</option><option value="xlsx">Excel workbook</option>
          </SelectField>
          <Button type="submit" disabled={exporting}>
            {exporting ? <RefreshCw size={15} className="analytics-spin" /> : reportFormat === 'pdf' ? <FileText size={15} /> : <FileSpreadsheet size={15} />}
            {exporting ? 'Preparing report…' : `Download ${reportFormat === 'pdf' ? 'PDF' : 'Excel'}`}
          </Button>
        </form>
        {exportError && <p className="auth-error analytics-export-error" role="alert">{exportError}</p>}
        <div className="analytics-report-note"><BarChart3 size={14} /> Supervisor exports only include resources within assigned campus areas.</div>
      </Card>
      <p className="analytics-updated">Data refreshed from campus records at {new Date(analytics.generatedAt).toLocaleString()}.</p>
    </div>
  )
}
