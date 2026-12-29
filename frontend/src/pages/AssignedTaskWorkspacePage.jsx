import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  Camera,
  Check,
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
  UserCheck,
  X,
  XCircle,
} from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import TaskPhoto from '../components/tasks/TaskPhoto.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { api, getApiError } from '../lib/api.js'
import { complaintCategoryLabel } from '../lib/complaintCategories.js'

const ResourceQrScanner = lazy(() => import('../components/tasks/ResourceQrScanner.jsx'))

const CHECKLIST_ITEMS = [
  { key: 'floorsCleaned', label: 'Floors cleaned & mopped' },
  { key: 'surfacesSanitized', label: 'Surfaces sanitized' },
  { key: 'wasteDisposed', label: 'Waste disposed properly' },
  { key: 'suppliesChecked', label: 'Supplies checked & restocked' },
]

function statusTone(status) {
  if (status === 'completed' || status === 'resolved' || status === 'closed' || status === 'verified') return 'success'
  if (status === 'in-progress' || status === 'pending-verification') return 'teal'
  if (status === 're-clean-required' || status === 'rejected') return 'danger'
  return 'warning'
}

function formatSlot(dateStr) {
  if (!dateStr) return 'Not scheduled'
  return new Date(dateStr).toLocaleString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function AssignedTaskWorkspacePage() {
  const { complaintId } = useParams()
  const { user } = useAuth()
  const isContractor = user.role === 'contractor'
  const isWorker = user.role === 'worker'

  const [dossier, setDossier] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [activeTab, setActiveTab] = useState(isWorker ? 'description' : 'assign')
  const [busy, setBusy] = useState(false)

  // Contractor review state
  const [rejectingSubId, setRejectingSubId] = useState('')
  const [rejectReason, setRejectReason] = useState('')

  // Worker QR attendance + evidence state
  const [showScanner, setShowScanner] = useState(false)
  const [evidenceStage, setEvidenceStage] = useState('before')
  const [afterPhotos, setAfterPhotos] = useState([])
  const [remarks, setRemarks] = useState('')
  const [checklist, setChecklist] = useState({
    floorsCleaned: true,
    surfacesSanitized: true,
    wasteDisposed: true,
    suppliesChecked: true,
  })

  const afterPreviews = useMemo(
    () => afterPhotos.map((file) => ({ file, url: URL.createObjectURL(file) })),
    [afterPhotos],
  )
  useEffect(() => () => afterPreviews.forEach((p) => URL.revokeObjectURL(p.url)), [afterPreviews])

  const loadDossier = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const { data } = await api.get(`/complaints/${complaintId}/inspect`)
      setDossier(data.dossier)
    } catch (requestError) {
      setError(getApiError(requestError))
    } finally {
      setLoading(false)
    }
  }, [complaintId])

  useEffect(() => { loadDossier() }, [loadDossier])

  async function assignWorker(worker) {
    const taskId = dossier?.complaint?.linkedTask?._id
    if (!taskId) return
    setBusy(true)
    try {
      await api.patch(`/tasks/${taskId}/assign-worker`, { workerId: worker._id })
      toast.success(`Work assigned to ${worker.fullName}.`)
      await loadDossier()
    } catch (requestError) {
      toast.error(getApiError(requestError))
    } finally {
      setBusy(false)
    }
  }

  async function handleContractorReview(action, sub) {
    const taskId = dossier?.complaint?.linkedTask?._id
    if (!taskId) return
    if (action === 'reject' && rejectReason.trim().length < 5) {
      toast.error('Enter a rejection reason (at least 5 characters).')
      return
    }
    setBusy(true)
    try {
      await api.patch(`/tasks/${taskId}/contractor-review`, {
        action,
        submissionId: sub._id,
        reason: action === 'reject' ? rejectReason.trim() : '',
      })
      toast.success(
        action === 'approve'
          ? 'Evidence approved & sent to supervisor!'
          : 'Evidence rejected and moved to history.',
      )
      setRejectingSubId('')
      setRejectReason('')
      await loadDossier()
    } catch (requestError) {
      toast.error(getApiError(requestError))
    } finally {
      setBusy(false)
    }
  }

  async function handleWorkerQrScan(scannedValue) {
    const taskId = dossier?.complaint?.linkedTask?._id
    if (!taskId) return
    setShowScanner(false)
    setBusy(true)
    try {
      await api.post(`/tasks/${taskId}/verify-resource`, { qrValue: scannedValue })
      await api.post(`/tasks/${taskId}/start`)
      toast.success('Attendance marked via QR code! You can now upload cleaning evidence.')
      await loadDossier()
    } catch (requestError) {
      toast.error(getApiError(requestError))
    } finally {
      setBusy(false)
    }
  }

  function handleChooseAfterPhotos(event) {
    const files = Array.from(event.target.files || [])
    if (files.length > 2) {
      toast.error('Upload no more than 2 after-cleaning photos.')
      event.target.value = ''
      return
    }
    if (files.some((f) => !['image/jpeg', 'image/png', 'image/webp'].includes(f.type) || f.size > 4 * 1024 * 1024)) {
      toast.error('Choose JPEG, PNG, or WebP photos under 4 MB each.')
      event.target.value = ''
      return
    }
    setAfterPhotos(files)
  }

  async function handleWorkerSubmitEvidence(event) {
    event.preventDefault()
    const taskId = dossier?.complaint?.linkedTask?._id
    if (!taskId) return
    if (!afterPhotos.length) {
      toast.error('Please upload at least 1 after-cleaning photo.')
      return
    }
    if (!CHECKLIST_ITEMS.every((item) => checklist[item.key])) {
      toast.error('Complete every item in the cleaning checklist.')
      return
    }
    setBusy(true)
    try {
      const formData = new FormData()
      formData.append('stage', evidenceStage)
      formData.append('checklist', JSON.stringify(checklist))
      formData.append('remarks', remarks.trim())
      formData.append('actionAt', new Date().toISOString())
      afterPhotos.forEach((file) => formData.append('afterPhotos', file))
      await api.post(`/tasks/${taskId}/submit`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      toast.success(`${evidenceStage.toUpperCase()} stage evidence submitted! Sent to contractor for review.`)
      setAfterPhotos([])
      setRemarks('')
      setEvidenceStage((curr) => (curr === 'before' ? 'during' : curr === 'during' ? 'after' : 'after'))
      await loadDossier()
    } catch (requestError) {
      toast.error(getApiError(requestError))
    } finally {
      setBusy(false)
    }
  }

  if (loading && !dossier) {
    return <div className="table-state" role="status">Loading task workspace…</div>
  }

  if (error && !dossier) {
    return (
      <div className="atw-page">
        <Link to="/app/assign-work" className="button button-outline button-sm">
          <ArrowLeft size={15} /> Back to Assign work
        </Link>
        <div className="auth-error" role="alert">{error}</div>
      </div>
    )
  }

  if (!dossier) return null

  const {
    complaint,
    resourceDetails,
    contractorWorkers = [],
    attendance = [],
    pendingSubmissions = [],
    evidenceHistory = [],
  } = dossier
  const linkedTask = complaint.linkedTask
  const taskStatus = linkedTask?.status || complaint.status
  const canAssignWorker = linkedTask && ['scheduled', 'pending', 're-clean-required'].includes(linkedTask.status)
  const isStartable = linkedTask && ['scheduled', 'pending', 're-clean-required'].includes(linkedTask.status)
  const isInProgress = linkedTask?.status === 'in-progress'
  const isPendingReview = linkedTask?.status === 'pending-verification'
  const isCompleted = linkedTask?.status === 'completed' || ['resolved', 'closed'].includes(complaint.status)
  const progressStep = isCompleted ? 3 : (isPendingReview || evidenceHistory.some((e) => e.status === 'pending-verification')) ? 2 : 1
  const latestRejected = evidenceHistory.find((e) => e.status === 'rejected')

  const contractorTabs = [
    { id: 'assign', label: '1. Assign Worker', icon: HardHat },
    { id: 'attendance', label: `2. Attendance (${attendance.length})`, icon: QrCode },
    { id: 'evidence', label: `3. Evidence (${pendingSubmissions.length})`, icon: Camera },
  ]
  const workerTabs = [
    { id: 'description', label: '1. Description', icon: FileText },
    { id: 'work', label: '2. Attendance & Evidence', icon: QrCode },
    { id: 'history', label: `3. Evidence History (${evidenceHistory.length})`, icon: History },
  ]
  const tabs = isWorker ? workerTabs : contractorTabs

  return (
    <div className="atw-page">
      <div className="atw-topbar">
        <Link to="/app/assign-work" className="button button-outline button-sm">
          <ArrowLeft size={15} /> Back to Assign work
        </Link>
        <Button variant="outline" size="sm" onClick={loadDossier} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'analytics-spin' : ''} /> Refresh
        </Button>
      </div>

      {/* Hero Header Card (adapted for i-Swachh SCET) */}
      <Card className="atw-hero-card">
        <div className="atw-hero-top">
          <div className="atw-badges">
            <Badge tone="teal">{complaint._id.slice(-8).toUpperCase()}</Badge>
            <Badge tone={statusTone(taskStatus)} dot>{taskStatus.replaceAll('-', ' ')}</Badge>
            {complaint.resource?.resourceId && <Badge tone="neutral">{complaint.resource.resourceId}</Badge>}
          </div>
          {resourceDetails?.location?.block && (
            <span className="atw-block-pill"><MapPin size={13} /> {resourceDetails.location.block}</span>
          )}
        </div>

        <h1>{complaint.title}</h1>
        <p className="atw-loc-line">
          <MapPin size={14} />
          {resourceDetails?.location?.building ? `${resourceDetails.location.building} · ` : ''}
          {resourceDetails?.location?.floor ? `${resourceDetails.location.floor} · ` : ''}
          {complaint.resource?.name || 'Campus resource'}
        </p>

        <div className="atw-info-tiles">
          <div className="atw-tile">
            <small><CalendarClock size={12} /> Scheduled Date</small>
            <b>{linkedTask?.scheduledAt ? new Date(linkedTask.scheduledAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}</b>
          </div>
          <div className="atw-tile atw-tile-accent">
            <small><Clock3 size={12} /> Time Slot</small>
            <b>{linkedTask?.scheduledAt ? new Date(linkedTask.scheduledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Flexible'}</b>
          </div>
          <div className="atw-tile">
            <small><AlertTriangle size={12} /> Deadline</small>
            <b>{new Date(complaint.resolutionDueAt).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</b>
          </div>
          <div className="atw-tile">
            <small><UserCheck size={12} /> Assigned Worker</small>
            <b>{linkedTask?.assignedWorker?.fullName || 'Not assigned yet'}</b>
          </div>
        </div>

        <ol className="atw-progress">
          <li className={progressStep >= 1 ? 'is-done' : ''}>
            <span>{progressStep > 1 ? '✓' : '1'}</span>
            <b>Work Assigned</b>
          </li>
          <li className={progressStep >= 2 ? 'is-done' : ''}>
            <span>{progressStep > 2 ? '✓' : '2'}</span>
            <b>Evidence Submitted</b>
          </li>
          <li className={progressStep >= 3 ? 'is-done' : ''}>
            <span>{progressStep >= 3 ? '✓' : '3'}</span>
            <b>Supervisor Verified</b>
          </li>
        </ol>
      </Card>

      {/* Sub-Tabs */}
      <div className="atw-subtabs" role="tablist" aria-label="Task workspace sections">
        {tabs.map((tab) => {
          const Icon = tab.icon
          const active = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              className={`atw-subtab ${active ? 'is-active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              <Icon size={15} />
              <span>{tab.label}</span>
            </button>
          )
        })}
      </div>

      {/* ================== CONTRACTOR TAB 1: ASSIGN WORKER ================== */}
      {!isWorker && activeTab === 'assign' && (
        <div className="inspect-info-grid">
          <Card className="inspect-card">
            <div className="inspect-card-head-row">
              <div>
                <h2>Your Workers ({contractorWorkers.length})</h2>
                <p className="inspect-muted">Select a worker below to assign this complaint task with all details and scheduled slot.</p>
              </div>
              {linkedTask?.assignedWorker && (
                <Badge tone="success">Assigned: {linkedTask.assignedWorker.fullName}</Badge>
              )}
            </div>

            {contractorWorkers.length === 0 ? (
              <div className="inspect-empty-box">
                <HardHat size={26} />
                <b>No workers under your account</b>
                <span>Ask the campus administrator to add workers under your contractor profile.</span>
              </div>
            ) : (
              <div className="atw-worker-grid">
                {contractorWorkers.map((worker, idx) => {
                  const isAssigned = linkedTask?.assignedWorker?._id === worker._id
                  return (
                    <div key={worker._id} className={`atw-worker-card ${isAssigned ? 'is-assigned' : ''}`}>
                      <div className="atw-wc-head">
                        <span className={`atw-wc-avatar ${isAssigned ? 'is-lead' : ''}`}>
                          {isAssigned ? <Check size={16} /> : idx + 1}
                        </span>
                        <div>
                          <b>{worker.fullName}</b>
                          <small>{worker.employeeId || worker.email}</small>
                        </div>
                        {isAssigned && <Badge tone="success">Assigned</Badge>}
                      </div>
                      <div className="atw-wc-meta">
                        <span>{worker.email}</span>
                        {worker.phone && <span>{worker.phone}</span>}
                      </div>
                      {canAssignWorker && !isAssigned && (
                        <Button size="sm" disabled={busy} onClick={() => assignWorker(worker)}>
                          <UserCheck size={14} /> Assign this work
                        </Button>
                      )}
                      {canAssignWorker && isAssigned && (
                        <Button size="sm" variant="outline" disabled>
                          <CheckCircle2 size={14} /> Currently assigned
                        </Button>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </Card>

          <Card className="inspect-card">
            <h2>Task Brief</h2>
            {complaint.photos?.[0] && (
              <div className="atw-brief-photo">
                <TaskPhoto photo={{ ...complaint.photos[0], path: complaint.photos[0].url }} label="Complaint photo" />
              </div>
            )}
            <dl className="inspect-summary-dl">
              <div><dt>Category</dt><dd>{complaintCategoryLabel(complaint.category)}</dd></div>
              <div><dt>Time Slot</dt><dd>{formatSlot(linkedTask?.scheduledAt)}</dd></div>
              <div><dt>Deadline</dt><dd>{formatSlot(complaint.resolutionDueAt)}</dd></div>
              <div><dt>Supervisor</dt><dd>{complaint.assignedSupervisor?.fullName || '—'}</dd></div>
            </dl>
            <div className="atw-desc-box">
              <small>Complaint Description</small>
              <p>{complaint.description}</p>
            </div>
            {complaint.officerInstructions && (
              <div className="atw-desc-box atw-desc-accent">
                <small>Supervisor Instructions</small>
                <p>{complaint.officerInstructions}</p>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* ================== CONTRACTOR TAB 2: ATTENDANCE ================== */}
      {!isWorker && activeTab === 'attendance' && (
        <Card className="inspect-card">
          <div className="inspect-card-head-row">
            <div>
              <h2>QR-Verified Attendance</h2>
              <p className="inspect-muted">Automatically recorded with timestamp when the worker scans the resource QR code.</p>
            </div>
            <Badge tone="success"><QrCode size={13} /> Live Sync</Badge>
          </div>

          {attendance.length > 0 ? (
            <div className="complaint-table-wrap">
              <table className="complaint-table">
                <thead>
                  <tr>
                    <th>Worker</th>
                    <th>QR Code</th>
                    <th>Check-In Time</th>
                    <th>Check-Out (Evidence)</th>
                    <th>Attempt</th>
                    <th>Status</th>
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
                      <td>{rec.checkOutAt ? new Date(rec.checkOutAt).toLocaleString() : 'Checked in · Active'}</td>
                      <td>#{rec.attempt}</td>
                      <td>
                        <Badge tone={rec.verificationStatus === 'verified' ? 'success' : rec.verificationStatus === 'rejected' ? 'danger' : 'teal'} dot>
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
              <b>Waiting for worker QR scan</b>
              <span>Once the assigned worker scans <code>{complaint.resource?.resourceId}</code>, attendance with exact timestamp will appear here and in the supervisor view.</span>
            </div>
          )}
        </Card>
      )}

      {/* ================== CONTRACTOR TAB 3: EVIDENCE ================== */}
      {!isWorker && activeTab === 'evidence' && (
        <div className="atw-stack">
          <Card className="inspect-card">
            <div className="inspect-card-head-row">
              <div>
                <h2>Worker Evidence Review</h2>
                <p className="inspect-muted">Approve to forward evidence to the supervisor, or reject so the worker re-cleans.</p>
              </div>
              <Button variant="outline" size="sm" onClick={loadDossier}>
                <RefreshCw size={14} /> Refresh
              </Button>
            </div>

            {pendingSubmissions.length === 0 ? (
              <div className="inspect-empty-box">
                <CheckCircle2 size={28} />
                <b>Evidence tab is clear</b>
                <span>No pending worker evidence submissions right now. Completed &amp; reviewed items appear in Evidence History below.</span>
              </div>
            ) : (
              <div className="inspect-evidence-list">
                {pendingSubmissions.map((sub) => {
                  const contractorApproved = sub.contractorReview?.status === 'approved'
                  return (
                    <article key={sub._id} className="inspect-evidence-card">
                      <div className="iec-head">
                        <div>
                          <b>Attempt #{sub.attempt} · {sub.worker?.fullName || 'Worker'}</b>
                          <small>Uploaded {new Date(sub.submittedAt).toLocaleString()} · QR: {sub.qrResourceId}</small>
                        </div>
                        <div className="atw-review-pills">
                          <span className={`ev-stage-chip stage-${sub.stage || 'after'}`}>
                            {(sub.stage || 'after').toUpperCase()}
                          </span>
                          <Badge tone={contractorApproved ? 'teal' : 'warning'} dot>
                            {contractorApproved ? 'Approved by you · Awaiting supervisor' : 'Pending your review'}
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

                      {sub.remarks && <p className="inspect-remarks">Worker remarks: {sub.remarks}</p>}

                      {isContractor && !contractorApproved && (
                        <div className="iec-actions">
                          <span className="atw-hint-text">Approve to forward to supervisor verification.</span>
                          <div className="iec-buttons">
                            <Button size="sm" variant="danger" disabled={busy} onClick={() => setRejectingSubId(sub._id)}>
                              <XCircle size={14} /> Reject
                            </Button>
                            <Button size="sm" disabled={busy} onClick={() => handleContractorReview('approve', sub)}>
                              <CheckCircle2 size={14} /> Approve &amp; Send to Supervisor
                            </Button>
                          </div>
                        </div>
                      )}

                      {rejectingSubId === sub._id && (
                        <div className="iec-reject-box">
                          <textarea
                            className="input complaint-description-input"
                            rows={2}
                            placeholder="Write why this evidence is rejected (shown to worker)…"
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                          />
                          <div className="iec-buttons">
                            <Button size="sm" variant="outline" onClick={() => setRejectingSubId('')}>Cancel</Button>
                            <Button size="sm" variant="danger" disabled={busy || rejectReason.trim().length < 5} onClick={() => handleContractorReview('reject', sub)}>
                              Confirm Reject
                            </Button>
                          </div>
                        </div>
                      )}
                    </article>
                  )
                })}
              </div>
            )}
          </Card>

          {/* Reviewed Evidence History visible to Contractor */}
          {evidenceHistory.filter((s) => s.status !== 'pending-verification').length > 0 && (
            <Card className="inspect-card">
              <h2><History size={16} /> Evidence History (Reviewed Decisions)</h2>
              <div className="inspect-evidence-list">
                {evidenceHistory.filter((s) => s.status !== 'pending-verification').map((sub) => (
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
                        <Badge tone={sub.status === 'verified' ? 'success' : 'danger'} dot>
                          {sub.status === 'verified' ? 'Approved by Supervisor' : `Rejected (${sub.contractorReview?.status === 'rejected' ? 'Contractor' : 'Supervisor'})`}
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
                    {sub.rejectionReason && (
                      <p className="catalogue-reject-note"><XCircle size={13} /> Reason: {sub.rejectionReason}</p>
                    )}
                  </article>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}

      {/* ================== WORKER TAB 1: DESCRIPTION ================== */}
      {isWorker && activeTab === 'description' && (
        <div className="inspect-info-grid">
          <Card className="inspect-card">
            <div className="inspect-card-head-row">
              <h2>Reported Issue Photo &amp; Description</h2>
              <Badge tone="neutral">{complaintCategoryLabel(complaint.category)}</Badge>
            </div>
            {complaint.photos?.length > 0 ? (
              <div className="atw-worker-photos">
                {complaint.photos.map((p) => (
                  <TaskPhoto key={p.filename} photo={{ ...p, path: p.url }} label="Before photo" />
                ))}
              </div>
            ) : (
              <div className="inspect-no-photo"><Camera size={24} /><span>No complaint photo uploaded</span></div>
            )}
            <div className="atw-desc-box">
              <small>Issue Description</small>
              <p>{complaint.description}</p>
            </div>
            {complaint.officerInstructions && (
              <div className="atw-desc-box atw-desc-accent">
                <small>Supervisor Instructions</small>
                <p>{complaint.officerInstructions}</p>
              </div>
            )}
          </Card>

          <Card className="inspect-card">
            <h2>Location &amp; Schedule Details</h2>
            <dl className="inspect-summary-dl">
              <div><dt>Building</dt><dd>{resourceDetails?.location?.building || '—'}</dd></div>
              <div><dt>Block</dt><dd>{resourceDetails?.location?.block || '—'}</dd></div>
              <div><dt>Floor</dt><dd>{resourceDetails?.location?.floor || '—'}</dd></div>
              <div><dt>Resource</dt><dd>{complaint.resource?.name} ({complaint.resource?.resourceId})</dd></div>
              <div><dt>Scheduled Slot</dt><dd>{formatSlot(linkedTask?.scheduledAt)}</dd></div>
              <div><dt>Target Deadline</dt><dd>{formatSlot(complaint.resolutionDueAt)}</dd></div>
              <div><dt>Contractor</dt><dd>{complaint.assignedContractor?.fullName || '—'}</dd></div>
            </dl>
            <Button onClick={() => setActiveTab('work')} className="atw-cta-full">
              <QrCode size={15} /> Go to Attendance &amp; Evidence
            </Button>
          </Card>
        </div>
      )}

      {/* ================== WORKER TAB 2: ATTENDANCE & EVIDENCE ================== */}
      {isWorker && activeTab === 'work' && (
        <div className="atw-stack">
          {linkedTask?.status === 're-clean-required' && latestRejected?.rejectionReason && (
            <div className="inspect-rejection-box">
              <XCircle size={18} />
              <div>
                <b>Previous evidence was rejected — please re-clean &amp; resubmit</b>
                <p>{latestRejected.rejectionReason}</p>
              </div>
            </div>
          )}

          {/* Attendance Card */}
          <Card className="inspect-card">
            <div className="inspect-card-head-row">
              <div>
                <h2>Step 1 · Mark Attendance via QR Code</h2>
                <p className="inspect-muted">Scan the QR sticker on <b>{complaint.resource?.name}</b> ({complaint.resource?.resourceId}).</p>
              </div>
              <Badge tone={isInProgress || isPendingReview || isCompleted ? 'success' : 'warning'} dot>
                {isInProgress || isPendingReview || isCompleted ? 'Attendance Marked' : 'Not Checked In'}
              </Badge>
            </div>

            {isStartable ? (
              showScanner ? (
                <Suspense fallback={<div className="table-state" role="status">Loading QR scanner…</div>}>
                  <ResourceQrScanner onScan={handleWorkerQrScan} onClose={() => setShowScanner(false)} />
                </Suspense>
              ) : (
                <Button size="lg" onClick={() => setShowScanner(true)} disabled={busy}>
                  <QrCode size={18} /> {busy ? 'Verifying QR…' : 'Scan Resource QR Code'}
                </Button>
              )
            ) : (
              <div className="atw-attendance-done">
                <ShieldCheck size={20} />
                <div>
                  <b>Attendance marked via QR scan</b>
                  <span>
                    Check-in time:{' '}
                    {new Date(linkedTask?.resourceVerifiedAt || linkedTask?.startedAt || attendance[0]?.checkInAt || Date.now()).toLocaleString()}
                  </span>
                </div>
              </div>
            )}
          </Card>

          {/* Evidence Upload Card */}
          <Card className="inspect-card">
            <div className="inspect-card-head-row">
              <div>
                <h2>Step 2 · Submit Cleaning Evidence</h2>
                <p className="inspect-muted">Select stage (Before / During / After) and upload photo proof.</p>
              </div>
              {isPendingReview && <Badge tone="teal" dot>{evidenceHistory.length} Submitted</Badge>}
              {isCompleted && <Badge tone="success" dot>Verified Complete</Badge>}
            </div>

            {isCompleted ? (
              <div className="atw-attendance-done">
                <CheckCircle2 size={20} />
                <div>
                  <b>Work verified &amp; completed</b>
                  <span>View the full approval trail in the Evidence History tab.</span>
                </div>
              </div>
            ) : (isInProgress || isPendingReview) ? (
              <form className="atw-evidence-form" onSubmit={handleWorkerSubmitEvidence}>
                {isPendingReview && (
                  <div className="atw-attendance-done">
                    <CheckCircle2 size={18} />
                    <div>
                      <b>{evidenceHistory.length} evidence submission{evidenceHistory.length === 1 ? '' : 's'} uploaded</b>
                      <span>You can upload additional stage photos below (Before / During / After).</span>
                    </div>
                  </div>
                )}

                <div className="ev-stage-picker" role="radiogroup" aria-label="Evidence stage">
                  {[
                    { key: 'before', label: 'Before', desc: 'Initial state' },
                    { key: 'during', label: 'During', desc: 'Work in progress' },
                    { key: 'after', label: 'After', desc: 'Cleaned result' },
                  ].map((st) => {
                    const uploaded = evidenceHistory.some((ev) => (ev.stage || 'after') === st.key)
                    const active = evidenceStage === st.key
                    return (
                      <button
                        key={st.key}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className={`ev-stage-btn ${active ? `is-active stage-btn-${st.key}` : ''}`}
                        onClick={() => setEvidenceStage(st.key)}
                      >
                        <b>{st.label} {uploaded && <Check size={12} />}</b>
                        <small>{st.desc}</small>
                      </button>
                    )
                  })}
                </div>

                <div className="atw-checklist">
                  {CHECKLIST_ITEMS.map((item) => (
                    <label key={item.key} className="atw-check-item">
                      <input
                        type="checkbox"
                        checked={checklist[item.key]}
                        onChange={(e) => setChecklist((curr) => ({ ...curr, [item.key]: e.target.checked }))}
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>

                <label className={`complaint-photo-upload ${afterPhotos.length ? 'has-photos' : ''}`}>
                  <ImagePlus size={18} />
                  <span>
                    <b>
                      {afterPhotos.length
                        ? `${afterPhotos.length} ${evidenceStage.toUpperCase()} photo${afterPhotos.length === 1 ? '' : 's'} selected`
                        : `Upload ${evidenceStage.toUpperCase()} stage photo (1–2 required)`}
                    </b>
                    <small>JPEG, PNG, or WebP · Max 4 MB each</small>
                  </span>
                  <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={handleChooseAfterPhotos} />
                </label>

                {afterPreviews.length > 0 && (
                  <div className="ai-photo-preview-grid">
                    {afterPreviews.map((p, idx) => (
                      <div key={p.url} className="ai-photo-preview-item">
                        <span className={`ev-stage-chip ev-stage-overlay stage-${evidenceStage}`}>
                          {evidenceStage.toUpperCase()}
                        </span>
                        <img src={p.url} alt={`${evidenceStage} preview ${idx + 1}`} />
                        <button type="button" onClick={() => setAfterPhotos((curr) => curr.filter((_, i) => i !== idx))}>
                          <X size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <label className="field">
                  <span className="field-label">Remarks (optional)</span>
                  <textarea
                    className="input complaint-description-input"
                    rows={3}
                    maxLength={500}
                    placeholder={`Add a note for this ${evidenceStage} stage photo…`}
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                  />
                </label>

                <Button type="submit" disabled={busy || !afterPhotos.length}>
                  <Send size={15} /> {busy ? 'Uploading…' : `Submit ${evidenceStage.charAt(0).toUpperCase() + evidenceStage.slice(1)} Evidence`}
                </Button>
              </form>
            ) : (
              <div className="inspect-empty-box">
                <QrCode size={24} />
                <b>Scan QR code first</b>
                <span>Mark your attendance above to unlock cleaning evidence upload.</span>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* ================== WORKER TAB 3: EVIDENCE HISTORY ================== */}
      {isWorker && activeTab === 'history' && (
        <Card className="inspect-card">
          <div className="inspect-card-head-row">
            <h2>Evidence History</h2>
            <Button variant="outline" size="sm" onClick={loadDossier}>
              <RefreshCw size={14} /> Refresh
            </Button>
          </div>

          {evidenceHistory.length === 0 ? (
            <div className="inspect-empty-box">
              <History size={26} />
              <b>No evidence submitted yet</b>
              <span>Your uploaded after-cleaning photos and contractor/supervisor decisions will appear here.</span>
            </div>
          ) : (
            <div className="inspect-evidence-list">
              {evidenceHistory.map((sub) => (
                <article key={sub._id} className="inspect-evidence-card">
                    <div className="iec-head">
                    <div>
                      <b>Attempt #{sub.attempt}</b>
                      <small>Uploaded {new Date(sub.submittedAt).toLocaleString()}</small>
                    </div>
                    <div className="atw-review-pills">
                      <span className={`ev-stage-chip stage-${sub.stage || 'after'}`}>
                        {(sub.stage || 'after').toUpperCase()}
                      </span>
                      <Badge tone={sub.contractorReview?.status === 'approved' ? 'success' : sub.contractorReview?.status === 'rejected' ? 'danger' : 'warning'}>
                        Contractor: {sub.contractorReview?.status || 'pending'}
                      </Badge>
                      <Badge tone={sub.status === 'verified' ? 'success' : sub.status === 'rejected' ? 'danger' : 'neutral'}>
                        Supervisor: {sub.status === 'verified' ? 'approved' : sub.status === 'rejected' ? 'rejected' : 'pending'}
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
                  {sub.remarks && <p className="inspect-remarks">Remarks: {sub.remarks}</p>}
                  {sub.rejectionReason && (
                    <p className="catalogue-reject-note"><XCircle size={13} /> Rejected reason: {sub.rejectionReason}</p>
                  )}
                </article>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  )
}
