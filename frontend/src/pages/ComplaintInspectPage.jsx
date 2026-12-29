import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  CalendarClock,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  FileText,
  HardHat,
  History,
  ImagePlus,
  MapPin,
  QrCode,
  RefreshCw,
  Send,
  ShieldCheck,
  UserRound,
  Users,
  XCircle,
} from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import Modal from '../components/ui/Modal.jsx'
import TaskPhoto from '../components/tasks/TaskPhoto.jsx'
import TextField from '../components/ui/TextField.jsx'
import VoiceInput from '../components/ui/VoiceInput.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { api, getApiError } from '../lib/api.js'
import { complaintCategoryLabel } from '../lib/complaintCategories.js'

const INSPECT_STEPS = [
  { key: 'submitted', label: 'Submitted', sub: 'Logged by reporter' },
  { key: 'review', label: 'Under Review', sub: 'Supervisor triage' },
  { key: 'assigned', label: 'Assigned', sub: 'Contractor set' },
  { key: 'progress', label: 'In Progress', sub: 'Field work active' },
  { key: 'verify', label: 'Verification', sub: 'Evidence uploaded' },
  { key: 'resolved', label: 'Resolved', sub: 'Verified complete' },
]

const SUB_TABS = [
  { id: 'info', label: '1. Complaint Info', icon: FileText },
  { id: 'team', label: '2. Contractor & Workers', icon: Users },
  { id: 'attendance', label: '3. Attendance', icon: CalendarClock },
  { id: 'evidence', label: '4. Worker Evidence', icon: Camera },
  { id: 'history', label: '5. Evidence History', icon: History },
]

function computeStepIndex(complaint, pendingSubmissions, evidenceHistory) {
  if (complaint.status === 'resolved' || complaint.status === 'closed') return 5
  if (pendingSubmissions.length > 0 || evidenceHistory.some((s) => s.status === 'pending-verification')) return 4
  if (complaint.status === 'in-progress') return 3
  if (complaint.assignedContractor) return 2
  if (complaint.approvalStatus === 'approved') return 1
  return 0
}

function toDateInput(d) {
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 10)
}
function toTimeInput(d) {
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
  return local.toISOString().slice(11, 16)
}

export default function ComplaintInspectPage() {
  const { complaintId } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const [activeTab, setActiveTab] = useState('info')
  const [dossier, setDossier] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // Assign worker state
  const [selectedWorkerId, setSelectedWorkerId] = useState('')

  // Evidence review state
  const [reviewScore, setReviewScore] = useState(90)
  const [rejectingSubId, setRejectingSubId] = useState('')
  const [rejectReason, setRejectReason] = useState('')

  // Verify & Complete / Post Modal
  const [verifyOpen, setVerifyOpen] = useState(false)
  const [postTitle, setPostTitle] = useState('')
  const [postDate, setPostDate] = useState(() => toDateInput(new Date()))
  const [postTime, setPostTime] = useState(() => toTimeInput(new Date()))
  const [postBadge, setPostBadge] = useState('Verified Clean')
  const [postLocation, setPostLocation] = useState('')
  const [postTeam, setPostTeam] = useState('')
  const [postDesc, setPostDesc] = useState('')
  const [selectedBefore, setSelectedBefore] = useState([])
  const [selectedAfter, setSelectedAfter] = useState([])
  const [uploadedBefore, setUploadedBefore] = useState([])
  const [uploadedAfter, setUploadedAfter] = useState([])

  const loadDossier = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const { data } = await api.get(`/complaints/${complaintId}/inspect`)
      setDossier(data.dossier)
      const task = data.dossier?.complaint?.linkedTask
      setSelectedWorkerId(task?.assignedWorker?._id || '')
    } catch (requestError) {
      setError(getApiError(requestError))
    } finally {
      setLoading(false)
    }
  }, [complaintId])

  useEffect(() => { loadDossier() }, [loadDossier])

  const allAvailableEvidencePhotos = useMemo(() => {
    if (!dossier) return []
    const items = []
    ;(dossier.complaint.photos || []).forEach((p) => {
      items.push({
        source: 'complaint',
        filename: p.filename,
        mimeType: p.mimeType,
        path: p.url,
        label: 'Report Photo',
        suggested: 'before',
      })
    })
    ;(dossier.evidenceHistory || []).forEach((sub) => {
      ;(sub.beforePhotos || []).forEach((p) => {
        items.push({
          source: 'cleaning',
          filename: p.filename,
          mimeType: p.mimeType,
          path: p.path,
          label: `Before · Attempt ${sub.attempt}`,
          suggested: 'before',
        })
      })
      ;(sub.afterPhotos || []).forEach((p) => {
        items.push({
          source: 'cleaning',
          filename: p.filename,
          mimeType: p.mimeType,
          path: p.path,
          label: `After · Attempt ${sub.attempt}`,
          suggested: 'after',
        })
      })
    })
    return items
  }, [dossier])

  function openVerifyModal() {
    if (!dossier) return
    const { complaint, resourceDetails } = dossier
    const now = new Date()
    const resName = complaint.resource?.name || 'Campus location'
    const blockName = resourceDetails?.location?.block || ''
    setPostTitle(`Cleanliness Restored at ${resName}`)
    setPostDate(toDateInput(now))
    setPostTime(toTimeInput(now))
    setPostBadge('Verified Clean')
    setPostLocation(resName)
    setPostTeam(complaint.assignedContractor?.fullName || 'Campus Hygiene Team')
    setPostDesc(
      `${blockName ? `${blockName} team` : 'Campus hygiene team'} cleaned and restored ${resName} (${complaint.resource?.resourceId || ''}).`,
    )
    setSelectedBefore(allAvailableEvidencePhotos.filter((p) => p.suggested === 'before').slice(0, 2))
    setSelectedAfter(allAvailableEvidencePhotos.filter((p) => p.suggested === 'after').slice(0, 2))
    setUploadedBefore([])
    setUploadedAfter([])
    setVerifyOpen(true)
  }

  function togglePhotoSelection(photo, bucket) {
    const key = `${photo.source}:${photo.filename}`
    if (bucket === 'before') {
      setSelectedBefore((prev) => (prev.some((p) => `${p.source}:${p.filename}` === key)
        ? prev.filter((p) => `${p.source}:${p.filename}` !== key)
        : [...prev, photo]))
    } else {
      setSelectedAfter((prev) => (prev.some((p) => `${p.source}:${p.filename}` === key)
        ? prev.filter((p) => `${p.source}:${p.filename}` !== key)
        : [...prev, photo]))
    }
  }

  async function assignWorker() {
    const taskId = dossier?.complaint?.linkedTask?._id
    if (!taskId || !selectedWorkerId) return
    setBusy(true)
    try {
      await api.patch(`/tasks/${taskId}/assign-worker`, { workerId: selectedWorkerId })
      toast.success('Worker assigned.')
      await loadDossier()
    } catch (requestError) {
      toast.error(getApiError(requestError))
    } finally {
      setBusy(false)
    }
  }

  async function reviewEvidence(action, sub) {
    const taskId = dossier?.complaint?.linkedTask?._id
    if (!taskId) return
    if (action === 'reject' && rejectReason.trim().length < 5) {
      toast.error('Enter a rejection reason (at least 5 characters).')
      return
    }
    setBusy(true)
    try {
      await api.patch(`/tasks/${taskId}/verify`, {
        action: action === 'verify' ? 'approve' : 'reject',
        submissionId: sub._id,
        ...(action === 'verify' ? { hygieneScore: Number(reviewScore) || 90 } : { reason: rejectReason.trim() }),
      })
      toast.success(action === 'verify' ? 'Evidence verified.' : 'Evidence rejected and returned for re-clean.')
      setRejectingSubId('')
      setRejectReason('')
      await loadDossier()
    } catch (requestError) {
      toast.error(getApiError(requestError))
    } finally {
      setBusy(false)
    }
  }

  async function submitVerifyComplete(publishPost) {
    setBusy(true)
    try {
      const formData = new FormData()
      formData.append('publishPost', String(publishPost))
      if (publishPost) {
        formData.append('title', postTitle)
        formData.append('description', postDesc)
        formData.append('locationLabel', postLocation)
        formData.append('teamLabel', postTeam)
        formData.append('highlightBadge', postBadge)
        const combinedDate = new Date(`${postDate}T${postTime || '12:00'}`)
        if (!Number.isNaN(combinedDate.getTime())) formData.append('completedAt', combinedDate.toISOString())
        formData.append('selectedBefore', JSON.stringify(selectedBefore.map((p) => ({ source: p.source, filename: p.filename, mimeType: p.mimeType }))))
        formData.append('selectedAfter', JSON.stringify(selectedAfter.map((p) => ({ source: p.source, filename: p.filename, mimeType: p.mimeType }))))
        uploadedBefore.forEach((file) => formData.append('beforeFiles', file))
        uploadedAfter.forEach((file) => formData.append('afterFiles', file))
      }
      await api.post(`/complaints/${complaintId}/verify-complete`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      toast.success(publishPost ? 'Verified and published to Posts!' : 'Complaint verified and marked complete.')
      setVerifyOpen(false)
      await loadDossier()
      if (publishPost) navigate('/app/posts')
    } catch (requestError) {
      toast.error(getApiError(requestError))
    } finally {
      setBusy(false)
    }
  }

  if (loading && !dossier) {
    return <div className="table-state" role="status">Loading inspection workspace…</div>
  }

  if (error && !dossier) {
    return (
      <div className="inspect-page">
        <Link to="/app/complaints" className="inspect-back-link"><ArrowLeft size={15} /> Back to catalogue</Link>
        <div className="auth-error" role="alert">{error}</div>
      </div>
    )
  }

  if (!dossier) return null

  const {
    complaint,
    resourceDetails,
    contractorWorkers = [],
    previousAssignments = [],
    attendance = [],
    pendingSubmissions = [],
    evidenceHistory = [],
    auditEvents = [],
  } = dossier

  const stepIndex = computeStepIndex(complaint, pendingSubmissions, evidenceHistory)
  const linkedTask = complaint.linkedTask
  const canStaffManage = ['admin', 'supervisor'].includes(user.role)
  const canVerifyComplete = canStaffManage && complaint.status !== 'resolved' && complaint.status !== 'closed'

  return (
    <div className="inspect-page">
      <div className="inspect-topbar-v2">
        <Link to="/app/complaints" className="button button-outline button-sm">
          <ArrowLeft size={15} /> Back to catalogue
        </Link>
        <div className="inspect-topbar-actions">
          <Button variant="outline" size="sm" onClick={loadDossier} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'analytics-spin' : ''} /> Refresh
          </Button>
          {canVerifyComplete && (
            <Button size="sm" onClick={openVerifyModal}>
              <CheckCircle2 size={15} /> Verify &amp; Complete
            </Button>
          )}
        </div>
      </div>

      <Card className="inspect-hero-card">
        <div className="inspect-badges-strip">
          <Badge tone="teal">{complaint._id.slice(-8).toUpperCase()}</Badge>
          {resourceDetails?.location?.block && <Badge tone="neutral">{resourceDetails.location.block}</Badge>}
          <Badge tone={complaint.isOverdue ? 'danger' : complaint.status === 'resolved' ? 'success' : 'warning'} dot>
            {complaint.isOverdue ? 'Overdue' : complaint.status.replaceAll('-', ' ')}
          </Badge>
          {complaint.endorsementCount > 0 && (
            <Badge tone="warning">+{complaint.endorsementCount} raised</Badge>
          )}
        </div>
        <h1>{complaint.title}</h1>

        <ol className="inspect-stepper-v2">
          {INSPECT_STEPS.map((st, idx) => (
            <li key={st.key} className={idx < stepIndex ? 'is-done' : idx === stepIndex ? 'is-active' : ''}>
              <span>{idx < stepIndex ? '✓' : idx + 1}</span>
              <div>
                <b>{st.label}</b>
                <small>{st.sub}</small>
              </div>
            </li>
          ))}
        </ol>
      </Card>

      <div className="inspect-subtabs" role="tablist" aria-label="Inspection sections">
        {SUB_TABS.map((tab) => {
          const Icon = tab.icon
          const active = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              className={`inspect-subtab ${active ? 'inspect-subtab-active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              <Icon size={15} />
              <span>{tab.label}</span>
              {tab.id === 'evidence' && pendingSubmissions.length > 0 && (
                <small className="inspect-tab-alert">{pendingSubmissions.length}</small>
              )}
              {tab.id === 'attendance' && attendance.length > 0 && (
                <small>{attendance.length}</small>
              )}
            </button>
          )
        })}
      </div>

      {/* 1. Complaint Info */}
      {activeTab === 'info' && (
        <div className="inspect-info-grid">
          <Card className="inspect-card">
            <div className="inspect-card-head-row">
              <h2>Original Report</h2>
              <Badge tone="neutral">{complaintCategoryLabel(complaint.category)}</Badge>
            </div>
            <div className="inspect-info-split">
              <div className="inspect-main-photo">
                {complaint.photos?.length > 0 ? (
                  <TaskPhoto photo={{ ...complaint.photos[0], path: complaint.photos[0].url }} label="Complaint photo" />
                ) : (
                  <div className="inspect-no-photo"><Camera size={22} /><span>No photo uploaded</span></div>
                )}
              </div>
              <div className="inspect-info-fields">
                <div className="inspect-field-box">
                  <small>Category</small>
                  <b>{complaintCategoryLabel(complaint.category)}</b>
                </div>
                <div className="inspect-field-box">
                  <small>Description</small>
                  <p>{complaint.description}</p>
                </div>
                <div className="inspect-field-box">
                  <small>Reported By</small>
                  <b>{complaint.reporter?.fullName || 'Campus reporter'} ({complaint.reporter?.role || 'user'})</b>
                  <span className="inspect-tiny">{new Date(complaint.createdAt).toLocaleString()}</span>
                </div>
              </div>
            </div>
          </Card>

          <Card className="inspect-card">
            <h2>Campus Location &amp; Assignment</h2>
            <dl className="inspect-summary-dl">
              <div><dt>Building</dt><dd>{resourceDetails?.location?.building || '—'}</dd></div>
              <div><dt>Block</dt><dd>{resourceDetails?.location?.block || '—'}</dd></div>
              <div><dt>Floor</dt><dd>{resourceDetails?.location?.floor || '—'}</dd></div>
              <div><dt>Resource</dt><dd>{complaint.resource?.name} ({complaint.resource?.resourceId})</dd></div>
              <div><dt>Supervisor</dt><dd>{complaint.assignedSupervisor?.fullName || 'Unassigned'}</dd></div>
              <div><dt>Contractor</dt><dd>{complaint.assignedContractor?.fullName || 'Unassigned'}</dd></div>
              <div><dt>Target Deadline</dt><dd className={complaint.isOverdue ? 'kpi-value-danger' : ''}>{new Date(complaint.resolutionDueAt).toLocaleString()}</dd></div>
              {complaint.officerInstructions && (
                <div className="inspect-dl-full"><dt>Instructions</dt><dd>{complaint.officerInstructions}</dd></div>
              )}
            </dl>
          </Card>
        </div>
      )}

      {/* 2. Contractor & Workers */}
      {activeTab === 'team' && (
        <div className="inspect-grid">
          <Card className="inspect-card inspect-card-wide">
            <div className="inspect-card-head-row">
              <div>
                <h2>Assigned Contractor &amp; Workers</h2>
                <p className="inspect-muted">
                  {complaint.assignedContractor
                    ? `${complaint.assignedContractor.fullName} · ${contractorWorkers.length} active worker${contractorWorkers.length === 1 ? '' : 's'}`
                    : 'No contractor assigned yet.'}
                </p>
              </div>
              {linkedTask?.assignedWorker && (
                <Badge tone="warning">Assigned Worker: {linkedTask.assignedWorker.fullName}</Badge>
              )}
            </div>

            {contractorWorkers.length > 0 ? (
              <div className="inspect-roster-grid">
                {contractorWorkers.map((worker, idx) => {
                  const isAssigned = linkedTask?.assignedWorker?._id === worker._id
                  return (
                    <div key={worker._id} className={`inspect-roster-card ${isAssigned ? 'irc-active' : ''}`}>
                      <div className="irc-head">
                        <span className={`irc-avatar ${isAssigned ? 'irc-avatar-lead' : ''}`}>
                          {isAssigned ? <HardHat size={17} /> : idx + 1}
                        </span>
                        <div>
                          <b>{worker.fullName}</b>
                          <small>{worker.employeeId || worker.email}</small>
                        </div>
                        {isAssigned && <Badge tone="warning">Assigned</Badge>}
                      </div>
                      <div className="irc-meta">
                        <span>Email: <b>{worker.email}</b></span>
                        <span>Phone: <b>{worker.phone || '—'}</b></span>
                      </div>
                      {linkedTask && ['scheduled', 'pending', 're-clean-required'].includes(linkedTask.status) && !isAssigned && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={async () => {
                            setSelectedWorkerId(worker._id)
                            setBusy(true)
                            try {
                              await api.patch(`/tasks/${linkedTask._id}/assign-worker`, { workerId: worker._id })
                              toast.success(`Assigned to ${worker.fullName}.`)
                              await loadDossier()
                            } catch (e) {
                              toast.error(getApiError(e))
                            } finally {
                              setBusy(false)
                            }
                          }}
                        >
                          Assign this worker
                        </Button>
                      )}
                    </div>
                  )
                })}
              </div>
            ) : (
              <p className="inspect-muted">No active workers linked to this contractor yet.</p>
            )}
          </Card>

          <Card className="inspect-card inspect-card-wide">
            <h2>Previously Assigned Contractors</h2>
            {previousAssignments.length > 0 ? (
              <ul className="inspect-audit-list">
                {previousAssignments.map((prev, i) => (
                  <li key={`${prev.contractor}-${i}`}>
                    <Building2 size={15} />
                    <div>
                      <b>{prev.contractorName}</b>
                      <small>Reassigned on {new Date(prev.archivedAt).toLocaleString()}</small>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="inspect-muted">Initial contractor assignment is active.</p>
            )}
          </Card>
        </div>
      )}

      {/* 3. Attendance (QR Check-In & Evidence Check-Out) */}
      {activeTab === 'attendance' && (
        <Card className="inspect-card">
          <div className="inspect-card-head-row">
            <div>
              <h2>QR-Verified Attendance Records</h2>
              <p className="inspect-muted">Recorded when the worker scans the resource QR code and uploads cleaning evidence.</p>
            </div>
            <Badge tone="success"><QrCode size={13} /> QR Verified</Badge>
          </div>

          {attendance.length > 0 ? (
            <div className="complaint-table-wrap">
              <table className="complaint-table">
                <thead>
                  <tr>
                    <th>Worker</th>
                    <th>QR Code Scanned</th>
                    <th>Check-In Time</th>
                    <th>Check-Out (Evidence)</th>
                    <th>Attempt</th>
                    <th>Verification Status</th>
                  </tr>
                </thead>
                <tbody>
                  {attendance.map((rec) => (
                    <tr key={rec.id}>
                      <td>
                        <b>{rec.worker?.fullName || 'Assigned worker'}</b>
                        <small>{rec.worker?.employeeId || ''}</small>
                      </td>
                      <td><code>{rec.qrResourceId || '—'}</code></td>
                      <td>{rec.checkInAt ? new Date(rec.checkInAt).toLocaleString() : '—'}</td>
                      <td>{rec.checkOutAt ? new Date(rec.checkOutAt).toLocaleString() : 'Active on site'}</td>
                      <td>#{rec.attempt}</td>
                      <td>
                        <Badge
                          tone={rec.verificationStatus === 'verified' ? 'success' : rec.verificationStatus === 'rejected' ? 'danger' : 'warning'}
                          dot
                        >
                          {rec.verificationStatus}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="inspect-empty-box">
              <QrCode size={26} />
              <b>Awaiting worker QR scan</b>
              <span>Once the assigned worker scans {complaint.resource?.resourceId} to start work, check-in &amp; check-out attendance will appear here.</span>
            </div>
          )}
        </Card>
      )}

      {/* 4. Worker Evidence (Pending Verify / Reject) */}
      {activeTab === 'evidence' && (
        <Card className="inspect-card">
          <div className="inspect-card-head-row">
            <div>
              <h2>Worker Evidence Verification</h2>
              <p className="inspect-muted">Review uploaded before &amp; after photos before verifying or returning for re-clean.</p>
            </div>
            <Button variant="outline" size="sm" onClick={loadDossier}>
              <RefreshCw size={14} /> Refresh
            </Button>
          </div>

          {pendingSubmissions.length === 0 ? (
            <div className="inspect-empty-box">
              <CheckCircle2 size={28} />
              <b>All evidence reviewed</b>
              <span>No pending evidence submissions waiting right now. Check Evidence History for past submissions.</span>
              <Button size="sm" onClick={() => setActiveTab('history')}>
                <History size={14} /> View Evidence History →
              </Button>
            </div>
          ) : (
            <div className="inspect-evidence-list">
              {pendingSubmissions.map((sub) => (
                <article key={sub._id} className="inspect-evidence-card">
                      <div className="iec-head">
                        <div>
                          <b>Attempt #{sub.attempt} · {sub.worker?.fullName || 'Worker'}</b>
                          <small>Submitted {new Date(sub.submittedAt).toLocaleString()} · QR: {sub.qrResourceId}</small>
                        </div>
                        <div className="atw-review-pills">
                          <span className={`ev-stage-chip stage-${sub.stage || 'after'}`}>
                            {(sub.stage || 'after').toUpperCase()}
                          </span>
                          {sub.contractorReview?.status === 'approved' && (
                            <Badge tone="success">Approved by contractor</Badge>
                          )}
                          <Badge tone="warning" dot>Pending supervisor review</Badge>
                        </div>
                      </div>

                      <div className="ev-stage-grid">
                        {[...(sub.afterPhotos || []), ...(sub.beforePhotos || [])].map((p) => {
                          const pStage = p.stage || sub.stage || 'after'
                          return (
                            <div key={p.filename} className="ev-stage-photo">
                              <span className={`ev-stage-chip ev-stage-overlay stage-${pStage}`}>
                                {pStage.toUpperCase()}
                              </span>
                              <TaskPhoto photo={p} label={`${pStage} stage evidence`} />
                            </div>
                          )
                        })}
                      </div>

                  {sub.remarks && <p className="inspect-remarks">Remarks: {sub.remarks}</p>}

                  {canStaffManage && (
                    <div className="iec-actions">
                      <label className="iec-score-field">
                        <span>Hygiene score</span>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          className="input"
                          value={reviewScore}
                          onChange={(e) => setReviewScore(e.target.value)}
                        />
                      </label>
                      <div className="iec-buttons">
                        <Button
                          size="sm"
                          variant="danger"
                          disabled={busy}
                          onClick={() => setRejectingSubId(sub._id)}
                        >
                          <XCircle size={14} /> Reject
                        </Button>
                        <Button
                          size="sm"
                          disabled={busy}
                          onClick={() => reviewEvidence('verify', sub)}
                        >
                          <CheckCircle2 size={14} /> Verify
                        </Button>
                      </div>
                    </div>
                  )}

                  {rejectingSubId === sub._id && (
                    <div className="iec-reject-box">
                      <textarea
                        className="input complaint-description-input"
                        rows={2}
                        placeholder="Write why this evidence is rejected (worker will re-clean)…"
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                      />
                      <div className="iec-buttons">
                        <Button size="sm" variant="outline" onClick={() => setRejectingSubId('')}>Cancel</Button>
                        <Button size="sm" variant="danger" disabled={busy || rejectReason.trim().length < 5} onClick={() => reviewEvidence('reject', sub)}>
                          Confirm reject
                        </Button>
                      </div>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* 5. Evidence History & Audit Log */}
      {activeTab === 'history' && (
        <div className="inspect-grid">
          <Card className="inspect-card inspect-card-wide">
            <div className="inspect-card-head-row">
              <h2>Action &amp; Evidence History</h2>
              <Button variant="outline" size="sm" onClick={loadDossier}>
                <RefreshCw size={14} /> Refresh
              </Button>
            </div>

            {evidenceHistory.length === 0 ? (
              <div className="inspect-empty-box">
                <Camera size={26} />
                <b>No field evidence uploaded yet</b>
                <span>Once the worker uploads before/after photographs, every submission with timestamps will appear here.</span>
              </div>
            ) : (
              <div className="inspect-evidence-list">
                {evidenceHistory.map((sub) => (
                  <article key={sub._id} className="inspect-evidence-card">
                    <div className="iec-head">
                      <div>
                        <b>Attempt #{sub.attempt} · {sub.worker?.fullName || 'Worker'}</b>
                        <small>{new Date(sub.submittedAt).toLocaleString()}</small>
                      </div>
                      <div className="atw-review-pills">
                        <span className={`ev-stage-chip stage-${sub.stage || 'after'}`}>
                          {(sub.stage || 'after').toUpperCase()}
                        </span>
                        {sub.contractorReview?.status && (
                          <Badge tone={sub.contractorReview.status === 'approved' ? 'success' : sub.contractorReview.status === 'rejected' ? 'danger' : 'warning'}>
                            Contractor: {sub.contractorReview.status}
                          </Badge>
                        )}
                        <Badge tone={sub.status === 'verified' ? 'success' : sub.status === 'rejected' ? 'danger' : 'warning'} dot>
                          {sub.status.replaceAll('-', ' ')}
                        </Badge>
                      </div>
                    </div>
                    <div className="ev-stage-grid">
                      {[...(sub.afterPhotos || []), ...(sub.beforePhotos || [])].map((p) => {
                        const pStage = p.stage || sub.stage || 'after'
                        return (
                          <div key={p.filename} className="ev-stage-photo">
                            <span className={`ev-stage-chip ev-stage-overlay stage-${pStage}`}>
                              {pStage.toUpperCase()}
                            </span>
                            <TaskPhoto photo={p} label={`${pStage} stage evidence`} />
                          </div>
                        )
                      })}
                    </div>
                    {sub.rejectionReason && <p className="catalogue-reject-note">Rejected reason: {sub.rejectionReason}</p>}
                  </article>
                ))}
              </div>
            )}
          </Card>

          <Card className="inspect-card inspect-card-wide">
            <h2>Chronological Audit Log</h2>
            {auditEvents.length ? (
              <ul className="inspect-audit-list">
                {auditEvents.map((ev) => (
                  <li key={ev._id}>
                    <CheckCircle2 size={15} />
                    <div>
                      <b>{ev.action.replaceAll('-', ' ')}</b>
                      <small>By: {ev.actor?.fullName || ev.actorRole} · {new Date(ev.occurredAt).toLocaleString()}</small>
                      {ev.details?.message && <p>{ev.details.message}</p>}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="inspect-muted">No audit events recorded yet.</p>
            )}
          </Card>
        </div>
      )}

      {/* Verify & Complete / Publish Public Post Modal */}
      <Modal
        open={verifyOpen}
        onClose={() => setVerifyOpen(false)}
        title="Verify & Complete"
        className="admin-modal verify-post-modal"
      >
        <div className="verify-post-body">
          {/* Live Public Post Preview */}
          <div className="verify-preview-card">
            <div className="verify-preview-label">
              <span>LIVE PUBLIC POST PREVIEW (VISIBLE IN POSTS TAB)</span>
              <Badge tone="teal">{resourceDetails?.location?.block || 'SCET'} · {complaint.resource?.resourceId}</Badge>
            </div>
            <h3>{postTitle || 'Cleanliness Restored'}</h3>
            <div className="post-card-meta">
              <span><MapPin size={12} /> {postLocation}</span>
              <span>{postDate} · {postTime}</span>
              <span><Users size={12} /> {postTeam}</span>
              {postBadge && <Badge tone="success">{postBadge}</Badge>}
            </div>
            <div className="post-compare-grid">
              <div className="post-photo-slot">
                <span className="post-photo-tag post-tag-before">Before ({selectedBefore.length + uploadedBefore.length})</span>
                <div className="post-photo-thumbs">
                  {selectedBefore.map((p) => <TaskPhoto key={`${p.source}:${p.filename}`} photo={p} label="Before" />)}
                  {!selectedBefore.length && !uploadedBefore.length && <div className="post-photo-empty">Select before photo below</div>}
                </div>
              </div>
              <div className="post-photo-slot">
                <span className="post-photo-tag post-tag-after">After ({selectedAfter.length + uploadedAfter.length})</span>
                <div className="post-photo-thumbs">
                  {selectedAfter.map((p) => <TaskPhoto key={`${p.source}:${p.filename}`} photo={p} label="After" />)}
                  {!selectedAfter.length && !uploadedAfter.length && <div className="post-photo-empty">Add after photo below</div>}
                </div>
              </div>
            </div>
            <p className="post-card-description">{postDesc}</p>
          </div>

          {/* Editable Metadata */}
          <div className="verify-form-grid">
            <div className="vf-full">
              <TextField label="Post Title" value={postTitle} onChange={(e) => setPostTitle(e.target.value)} required />
            </div>
            <TextField label="Completion Date" type="date" value={postDate} onChange={(e) => setPostDate(e.target.value)} required />
            <TextField label="Completion Time" type="time" value={postTime} onChange={(e) => setPostTime(e.target.value)} required />
            <TextField label="Highlight Tag" value={postBadge} onChange={(e) => setPostBadge(e.target.value)} placeholder="e.g. Verified Clean" />
            <TextField label="Location / Resource" value={postLocation} onChange={(e) => setPostLocation(e.target.value)} required />
            <div className="vf-full">
              <TextField label="Contractor / Team Name" value={postTeam} onChange={(e) => setPostTeam(e.target.value)} />
            </div>
            <div className="vf-full field">
              <span className="field-label">Completion Description</span>
              <VoiceInput onTranscript={(spoken) => setPostDesc((cur) => `${cur} ${spoken}`.trim())} />
              <textarea
                className="input complaint-description-input"
                rows={3}
                value={postDesc}
                onChange={(e) => setPostDesc(e.target.value)}
              />
            </div>
          </div>

          {/* Evidence Photo Selector */}
          {allAvailableEvidencePhotos.length > 0 && (
            <div className="verify-evidence-picker">
              <b>Select Before &amp; After Photos from Evidence ({allAvailableEvidencePhotos.length})</b>
              <div className="vep-grid">
                {allAvailableEvidencePhotos.map((photo) => {
                  const key = `${photo.source}:${photo.filename}`
                  const inBefore = selectedBefore.some((p) => `${p.source}:${p.filename}` === key)
                  const inAfter = selectedAfter.some((p) => `${p.source}:${p.filename}` === key)
                  return (
                    <div key={key} className="vep-item">
                      <TaskPhoto photo={photo} label={photo.label} />
                      <div className="vep-btns">
                        <button type="button" className={inBefore ? 'vep-active-before' : ''} onClick={() => togglePhotoSelection(photo, 'before')}>
                          {inBefore ? '✓ Before' : '+ Before'}
                        </button>
                        <button type="button" className={inAfter ? 'vep-active-after' : ''} onClick={() => togglePhotoSelection(photo, 'after')}>
                          {inAfter ? '✓ After' : '+ After'}
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* Extra File Uploads */}
          <div className="verify-upload-row">
            <label className="complaint-photo-upload">
              <ImagePlus size={18} />
              <span><b>Upload extra Before photo</b><small>{uploadedBefore.length ? `${uploadedBefore.length} selected` : 'JPEG, PNG, WebP'}</small></span>
              <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(e) => setUploadedBefore(Array.from(e.target.files || []).slice(0, 3))} />
            </label>
            <label className="complaint-photo-upload">
              <ImagePlus size={18} />
              <span><b>Upload extra After photo</b><small>{uploadedAfter.length ? `${uploadedAfter.length} selected` : 'JPEG, PNG, WebP'}</small></span>
              <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(e) => setUploadedAfter(Array.from(e.target.files || []).slice(0, 3))} />
            </label>
          </div>

          <div className="verify-modal-footer">
            <Button type="button" variant="outline" disabled={busy} onClick={() => submitVerifyComplete(false)}>
              Verify Only (Without Post)
            </Button>
            <div className="verify-modal-footer-right">
              <Button type="button" variant="outline" disabled={busy} onClick={() => setVerifyOpen(false)}>Cancel</Button>
              <Button type="button" disabled={busy} onClick={() => submitVerifyComplete(true)}>
                <Send size={14} /> {busy ? 'Publishing…' : 'Post'}
              </Button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  )
}
