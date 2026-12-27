import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Bell, Camera, Check, Clock3, Eye, ImagePlus, Link2, MapPin, Mic, RotateCcw, Send, ShieldCheck, Sparkles, UserRound, X } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '../context/AuthContext.jsx'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import Modal from '../components/ui/Modal.jsx'
import SelectField from '../components/ui/SelectField.jsx'
import TaskPhoto from '../components/tasks/TaskPhoto.jsx'
import TextField from '../components/ui/TextField.jsx'
import { api, getApiError } from '../lib/api.js'

const ResourceQrScanner = lazy(() => import('../components/tasks/ResourceQrScanner.jsx'))

const categories = [
  ['dirty-washroom', 'Dirty washroom'],
  ['water-leakage', 'Water leakage'],
  ['overflowing-dustbin', 'Overflowing dustbin'],
  ['bad-smell', 'Bad smell'],
  ['unclean-classroom', 'Unclean classroom'],
  ['broken-sanitation-facilities', 'Broken sanitation facilities'],
  ['other-hygiene-issues', 'Other hygiene issues'],
]
const sampleVoiceDescription = 'There is water pooling beside the wash basin near the entrance.'
const sampleImageCategory = 'water-leakage'
const sampleImageConfidence = 87

const statusNames = {
  open: 'Open',
  assigned: 'Assigned',
  'in-progress': 'In progress',
  resolved: 'Resolved',
  closed: 'Closed',
}

function statusTone(status, overdue) {
  if (overdue) return 'warning'
  if (status === 'closed') return 'success'
  if (status === 'resolved') return 'teal'
  return 'neutral'
}

function ComplaintPhoto({ photo }) {
  return <TaskPhoto photo={{ ...photo, path: photo.url }} label="Complaint photo" />
}

function CreateComplaintModal({ open, onClose, onCreated }) {
  const [category, setCategory] = useState('')
  const [description, setDescription] = useState('')
  const [qrValue, setQrValue] = useState('')
  const [resource, setResource] = useState(null)
  const [showScanner, setShowScanner] = useState(false)
  const [photos, setPhotos] = useState([])
  const [imageDemo, setImageDemo] = useState(false)
  const [imageWarningDemo, setImageWarningDemo] = useState(false)
  const [showVoiceDemo, setShowVoiceDemo] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setCategory('')
    setDescription('')
    setQrValue('')
    setResource(null)
    setShowScanner(false)
    setPhotos([])
    setImageDemo(false)
    setImageWarningDemo(false)
    setShowVoiceDemo(false)
    setError('')
  }, [open])

  async function resolveQr(value) {
    setShowScanner(false)
    setBusy(true)
    setError('')
    try {
      const { data } = await api.get('/complaints/resources/resolve', { params: { qrValue: value.trim() } })
      setResource(data.resource)
      setQrValue(value.trim())
      toast.success(`Resource identified: ${data.resource.name}.`)
    } catch (requestError) {
      setResource(null)
      setError(getApiError(requestError))
    } finally {
      setBusy(false)
    }
  }

  function choosePhotos(event) {
    const files = Array.from(event.target.files || [])
    if (files.length > 3) {
      setError('Choose no more than three complaint photos.')
      event.target.value = ''
      return
    }
    if (files.some((file) => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 4 * 1024 * 1024)) {
      setError('Choose JPEG, PNG, or WebP photos no larger than 4 MB each.')
      event.target.value = ''
      return
    }
    setError('')
    setPhotos(files)
  }

  function addSampleVoiceText() {
    const updated = description.trim()
      ? `${description.trim()}\n${sampleVoiceDescription}`
      : sampleVoiceDescription
    if (updated.length > 2000) {
      setError('There is not enough room to add the sample text.')
      return
    }
    setDescription(updated)
    toast.success('Sample text added. Review and edit it before submitting.')
  }

  async function submit(event) {
    event.preventDefault()
    if (!resource) {
      setError('Scan or enter the campus resource QR code first.')
      return
    }
    setBusy(true)
    setError('')
    const formData = new FormData()
    formData.append('category', category)
    formData.append('description', description)
    formData.append('qrValue', qrValue)
    photos.forEach((photo) => formData.append('photos', photo))
    try {
      const { data } = await api.post('/complaints', formData, { headers: { 'Content-Type': 'multipart/form-data' } })
      toast.success(data.message)
      onCreated(data)
      onClose()
    } catch (requestError) {
      setError(getApiError(requestError))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Report a campus hygiene issue" className="admin-modal complaint-create-modal">
      <p className="modal-copy">Tell the campus team where the issue is and what needs attention. Your report stays attached to your account.</p>
      {error && <div className="auth-error" role="alert">{error}</div>}
      <form className="complaint-form" onSubmit={submit}>
        <section className="complaint-form-step">
          <div className="task-step-heading"><span>1</span><div><b>Identify the campus resource</b><small>Scan the QR code on the space, or enter its printed code.</small></div></div>
          {resource
            ? <div className="complaint-resource-selected"><MapPin size={16} /><span><b>{resource.name}</b><small>{resource.resourceId} · {resource.type}</small></span><Button type="button" variant="quiet" size="sm" onClick={() => { setResource(null); setQrValue('') }}>Change</Button></div>
            : <>
              {!showScanner
                ? <Button type="button" variant="outline" onClick={() => setShowScanner(true)}><Camera size={15} /> Scan campus QR code</Button>
                : <Suspense fallback={<div className="table-state" role="status">Loading camera scanner…</div>}><ResourceQrScanner onScan={resolveQr} /></Suspense>}
              <div className="complaint-qr-entry">
                <TextField label="Printed resource QR code" value={qrValue} onChange={(event) => setQrValue(event.target.value)} placeholder="ISWACHH:SCET-…" maxLength={120} />
                <Button type="button" variant="outline" onClick={() => resolveQr(qrValue)} disabled={busy || !qrValue.trim()}>Identify resource</Button>
              </div>
            </>}
        </section>
        <SelectField label="Complaint category" value={category} onChange={(event) => setCategory(event.target.value)} required>
          <option value="">Choose an issue</option>
          {categories.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
        </SelectField>
        <label className="field">
          <span className="field-label">What needs attention?</span>
          <textarea className="input complaint-description-input" value={description} onChange={(event) => setDescription(event.target.value)} minLength={10} maxLength={2000} rows={4} placeholder="Describe what you noticed and where in the space it is." required />
          <span className="field-hint">10–2,000 characters · Avoid including personal or sensitive information.</span>
        </label>
        <label className="complaint-photo-upload">
          <ImagePlus size={17} /><span><b>Add complaint photos</b><small>{photos.length ? photos.map((photo) => photo.name).join(', ') : 'Optional · Up to 3 JPEG, PNG, or WebP photos · 4 MB each'}</small></span>
          <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={choosePhotos} />
        </label>
        <section className="complaint-demo-tools" aria-label="Simulated media demonstrations">
          <div className="complaint-demo-heading"><Sparkles size={16} /><div><b>Simulated media demos</b><small>These examples do not analyze your photos or use your microphone.</small></div><Badge tone="warning">Demo only</Badge></div>
          <div className="complaint-demo-actions">
            <Button type="button" variant="outline" size="sm" onClick={() => setImageDemo((current) => !current)}><Eye size={14} />Show image classification demo</Button>
            <Button type="button" variant="outline" size="sm" onClick={() => setImageWarningDemo((current) => !current)}><AlertTriangle size={14} />Show image warning demo</Button>
            <Button type="button" variant="outline" size="sm" onClick={() => setShowVoiceDemo((current) => !current)}><Mic size={14} />Show voice-text demo</Button>
          </div>
          {(imageDemo || imageWarningDemo || showVoiceDemo) && (
            <div className="complaint-demo-results">
              {imageDemo && <div className="complaint-demo-result"><b>Illustrative classification result</b><span>Example category: {categories.find(([value]) => value === sampleImageCategory)?.[1]} · Example confidence: {sampleImageConfidence}%</span><small>This fixed sample is not based on the selected image and is not a verified prediction.</small></div>}
              {imageWarningDemo && <div className="complaint-demo-result"><b>Example image warning</b><span>Sample warning: image may be blurry or unrelated to the selected issue.</span><small>No photo was inspected. This example does not validate image quality or content.</small></div>}
              {showVoiceDemo && <div className="complaint-demo-result"><b>Sample voice-to-text workflow</b><span>“{sampleVoiceDescription}”</span><small>No microphone access or speech recognition is used. Add this sample explicitly if you want to edit it in your report.</small><Button type="button" variant="quiet" size="sm" onClick={addSampleVoiceText}>Add sample to description</Button></div>}
            </div>
          )}
        </section>
        <div className="modal-actions"><Button type="button" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" disabled={busy || !category || description.trim().length < 10}>{busy ? 'Submitting…' : 'Submit complaint'} <Send size={14} /></Button></div>
      </form>
    </Modal>
  )
}

function ComplaintDetails({ complaint, user, supervisors, onChanged, onClose }) {
  const [supervisorId, setSupervisorId] = useState(user.role === 'supervisor' ? user.id : complaint.assignedSupervisor?._id || '')
  const [teamName, setTeamName] = useState(complaint.responsibleTeam || '')
  const [message, setMessage] = useState('')
  const [rating, setRating] = useState('')
  const [ratingComment, setRatingComment] = useState('')
  const [reopenReason, setReopenReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [auditEvents, setAuditEvents] = useState([])
  const [auditLoading, setAuditLoading] = useState(false)
  const isStaff = ['admin', 'supervisor'].includes(user.role)
  const isReporter = complaint.reporter?._id === user.id
  const canManage = user.role === 'admin'
    || (user.role === 'supervisor' && (!complaint.assignedSupervisor || complaint.assignedSupervisor._id === user.id))

  useEffect(() => {
    if (!isStaff) return undefined
    let active = true
    setAuditLoading(true)
    api.get(`/complaints/${complaint._id}/audit`)
      .then(({ data }) => { if (active) setAuditEvents(data.events) })
      .catch((requestError) => { if (active) setError(getApiError(requestError)) })
      .finally(() => { if (active) setAuditLoading(false) })
    return () => { active = false }
  }, [complaint._id, isStaff])

  async function saveRequest(path, method, body, successMessage) {
    setBusy(true)
    setError('')
    try {
      await api.request({ url: path, method, data: body })
      toast.success(successMessage)
      await onChanged()
      onClose()
    } catch (requestError) {
      setError(getApiError(requestError))
    } finally {
      setBusy(false)
    }
  }

  async function submitUpdate(event) {
    event.preventDefault()
    if (!message.trim()) return
    await saveRequest(`/complaints/${complaint._id}/updates`, 'POST', { message }, 'Progress update added.')
  }

  async function assign(event) {
    event.preventDefault()
    await saveRequest(`/complaints/${complaint._id}/assign`, 'PATCH', {
      supervisorId,
      responsibleTeam: teamName,
    }, 'Complaint assignment saved.')
  }

  async function changeStatus(status) {
    await saveRequest(`/complaints/${complaint._id}/status`, 'PATCH', { status, message }, status === 'resolved' ? 'Complaint marked resolved.' : 'Work started on this complaint.')
  }

  async function linkDuplicate(targetComplaintId) {
    await saveRequest(`/complaints/${complaint._id}/link`, 'PATCH', { targetComplaintId }, 'Complaint linked to the existing issue.')
  }

  async function confirmResolution(event) {
    event.preventDefault()
    await saveRequest(`/complaints/${complaint._id}/confirm`, 'POST', { cleanlinessRating: rating, ratingComment }, 'Resolution confirmed. Thank you for the cleanliness rating.')
  }

  async function reopen(event) {
    event.preventDefault()
    await reopenComplaint()
  }

  async function reopenComplaint() {
    if (reopenReason.trim().length < 5) {
      setError('Explain what remains unsatisfactory in at least 5 characters.')
      return
    }
    await saveRequest(`/complaints/${complaint._id}/reopen`, 'POST', { reason: reopenReason }, 'Complaint reopened for follow-up.')
  }

  return (
    <Modal open={Boolean(complaint)} onClose={onClose} title="Complaint details" className="admin-modal complaint-detail-modal">
      {error && <div className="auth-error" role="alert">{error}</div>}
      <div className="complaint-detail-heading">
        <div><span className="panel-eyebrow">{complaint._id.slice(-8).toUpperCase()} · {categories.find(([key]) => key === complaint.category)?.[1] || complaint.category}</span><h3>{complaint.title}</h3></div>
        <Badge tone={statusTone(complaint.status, complaint.isOverdue)} dot>{complaint.isOverdue ? 'Overdue' : statusNames[complaint.status]}</Badge>
      </div>
      <div className="complaint-detail-meta">
        <span><MapPin size={14} /> {complaint.resource?.name} · {complaint.resource?.resourceId}</span>
        <span><Clock3 size={14} /> Due {new Date(complaint.resolutionDueAt).toLocaleString()}</span>
        <span><UserRound size={14} /> {isStaff ? `Reported by ${complaint.reporter?.fullName || 'Campus member'}` : complaint.assignedSupervisor ? `Assigned to ${complaint.assignedSupervisor.fullName}` : 'Awaiting supervisor assignment'}</span>
        {complaint.responsibleTeam && <span><ShieldCheck size={14} /> {complaint.responsibleTeam}</span>}
      </div>
      <p className="complaint-detail-description">{complaint.description}</p>
      {complaint.linkedComplaint && <div className="complaint-linked-note"><Link2 size={15} /> Linked to existing issue <b>{complaint.linkedComplaint.title}</b> · {statusNames[complaint.linkedComplaint.status]}</div>}

      {complaint.photos?.length > 0 && <section className="complaint-detail-section"><h4>Submitted photos</h4><div className="task-photo-grid">{complaint.photos.map((photo) => <ComplaintPhoto key={photo.filename} photo={photo} />)}</div></section>}

      {canManage && !complaint.linkedComplaint && complaint.potentialDuplicates?.length > 0 && <section className="complaint-detail-section">
        <h4><Link2 size={14} /> Similar open reports at this resource</h4>
        <div className="complaint-duplicate-list">{complaint.potentialDuplicates.map((candidate) => <div key={candidate._id}>
          <span><b>{candidate.title}</b><small>{candidate.reporter?.fullName || 'Campus reporter'} · {candidate.similarity}% description similarity</small></span>
          <Button size="sm" variant="outline" onClick={() => linkDuplicate(candidate._id)} disabled={busy}>Link report</Button>
        </div>)}</div>
      </section>}

      {canManage && ['open', 'assigned'].includes(complaint.status) && <form className="complaint-staff-form" onSubmit={assign}>
        <h4>Assign responsible supervisor</h4>
        {user.role === 'admin'
          ? <SelectField label="Active supervisor" value={supervisorId} onChange={(event) => setSupervisorId(event.target.value)} required>
            <option value="">Choose a supervisor</option>{supervisors.map((supervisor) => <option key={supervisor._id} value={supervisor._id}>{supervisor.fullName} · {supervisor.email}</option>)}
          </SelectField>
          : <p className="complaint-assignment-owner">This report will be assigned to you as the responsible supervisor.</p>}
        <TextField label="Responsible team (optional)" value={teamName} onChange={(event) => setTeamName(event.target.value)} maxLength={100} placeholder="e.g. Campus plumbing team" />
        <Button type="submit" disabled={busy || (user.role === 'admin' && !supervisorId)}>{busy ? 'Saving…' : complaint.status === 'assigned' ? 'Update assignment' : 'Assign complaint'}</Button>
      </form>}

      {canManage && complaint.status === 'assigned' && <div className="complaint-action-row"><Button type="button" onClick={() => changeStatus('in-progress')} disabled={busy}><Check size={14} /> Start work</Button></div>}
      {canManage && complaint.status === 'in-progress' && <div className="complaint-action-row">
        <TextField label="Resolution note" value={message} onChange={(event) => setMessage(event.target.value)} maxLength={500} placeholder="What was fixed or cleaned?" />
        <Button type="button" onClick={() => changeStatus('resolved')} disabled={busy}><Check size={14} /> Mark resolved</Button>
      </div>}
      {canManage && ['open', 'assigned', 'in-progress'].includes(complaint.status) && <form className="complaint-progress-form" onSubmit={submitUpdate}>
        <TextField label="Progress update for the reporter" value={message} onChange={(event) => setMessage(event.target.value)} minLength={5} maxLength={500} placeholder="Share a brief update about the work." />
        <Button type="submit" variant="outline" disabled={busy || message.trim().length < 5}><Send size={14} /> Add update</Button>
      </form>}

      {isReporter && complaint.status === 'resolved' && <form className="complaint-feedback-form" onSubmit={confirmResolution}>
        <h4>Is the issue resolved to your satisfaction?</h4>
        <div className="complaint-rating-fields">
          <SelectField label="Cleanliness rating" value={rating} onChange={(event) => setRating(event.target.value)} required>
            <option value="">Rate the cleaned area</option><option value="5">5 · Excellent</option><option value="4">4 · Good</option><option value="3">3 · Acceptable</option><option value="2">2 · Needs more attention</option><option value="1">1 · Unsatisfactory</option>
          </SelectField>
          <TextField label="Optional comment" value={ratingComment} onChange={(event) => setRatingComment(event.target.value)} maxLength={500} placeholder="Add feedback about the resolution." />
        </div>
        <div className="complaint-action-row"><Button type="submit" disabled={busy || !rating}><Check size={14} /> Confirm and close</Button><Button type="button" variant="outline" onClick={() => { setReopenReason('The issue was not resolved to my satisfaction.'); document.getElementById('complaint-reopen-reason')?.focus() }}><RotateCcw size={14} /> Reopen instead</Button></div>
        <label className="field"><span className="field-label">Reopen reason</span><textarea id="complaint-reopen-reason" className="input complaint-description-input" value={reopenReason} onChange={(event) => setReopenReason(event.target.value)} minLength={5} maxLength={500} rows={2} placeholder="Explain what remains unsatisfactory." /></label>
        <Button type="button" variant="danger" onClick={reopenComplaint} disabled={busy || reopenReason.trim().length < 5}>Reopen complaint</Button>
      </form>}
      {isReporter && complaint.status === 'closed' && <form className="complaint-feedback-form" onSubmit={reopen}>
        <h4>Still experiencing the issue?</h4>
        {complaint.cleanlinessRating && <p className="complaint-rating-saved">Your cleanliness rating: <b>{complaint.cleanlinessRating}/5</b>{complaint.ratingComment ? ` · ${complaint.ratingComment}` : ''}</p>}
        <label className="field"><span className="field-label">Why should this complaint be reopened?</span><textarea className="input complaint-description-input" value={reopenReason} onChange={(event) => setReopenReason(event.target.value)} minLength={5} maxLength={500} rows={2} placeholder="Describe what remains unsatisfactory." required /></label>
        <Button type="submit" variant="outline" disabled={busy || reopenReason.trim().length < 5}><RotateCcw size={14} /> Reopen complaint</Button>
      </form>}

      <section className="complaint-detail-section">
        <h4>Progress and escalation history</h4>
        {complaint.escalationHistory?.length > 0 && <div className="complaint-escalation-history">{complaint.escalationHistory.map((item, index) => <p key={`${item.level}-${index}`}><AlertTriangle size={13} /> Escalated to {item.level} · {new Date(item.escalatedAt).toLocaleString()} · {item.reason}</p>)}</div>}
        <ol className="complaint-timeline">
          {[...(complaint.updates || [])].reverse().map((update) => <li key={update._id || `${update.kind}-${update.createdAt}`}>
            <span className={`complaint-timeline-dot status-${update.status}`} />
            <div><p>{update.message}</p><small>{update.actor?.fullName || 'i-Swachh system'} · {new Date(update.createdAt).toLocaleString()}</small></div>
          </li>)}
        </ol>
        {isStaff && <div className="task-audit-trail">
          <h3><ShieldCheck size={14} /> Immutable audit events</h3>
          {auditLoading ? <p className="task-evidence-empty">Loading audit history…</p> : auditEvents.length
            ? <ol>{auditEvents.map((event) => <li key={event._id}><b>{event.action.replaceAll('-', ' ')}</b><span>{event.actor?.fullName || 'i-Swachh system'} · {new Date(event.occurredAt).toLocaleString()}</span>{event.details?.message && <small>{event.details.message}</small>}</li>)}</ol>
            : <p className="task-evidence-empty">No immutable audit events are recorded yet.</p>}
        </div>}
      </section>
    </Modal>
  )
}

function ComplaintPolicyForm() {
  const [policy, setPolicy] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    api.get('/complaints/policy')
      .then(({ data }) => setPolicy(data.policy))
      .catch((requestError) => setError(getApiError(requestError)))
  }, [])

  async function save(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      const { data } = await api.patch('/complaints/policy', policy)
      setPolicy(data.policy)
      setSuccess('Complaint resolution and escalation deadlines updated.')
      toast.success('Complaint deadlines saved.')
    } catch (requestError) {
      setError(getApiError(requestError))
    } finally {
      setBusy(false)
    }
  }

  if (!policy) return <Card className="complaint-policy-card"><div className="table-state" role="status">Loading complaint deadlines…</div>{error && <div className="auth-error" role="alert">{error}</div>}</Card>

  return <Card className="complaint-policy-card">
    <div className="panel-heading"><div><span className="panel-eyebrow">ADMIN CONTROLS</span><h2>Resolution deadlines</h2></div></div>
    <p>Set the maximum resolution time for each issue category. Supervisors are notified when a deadline passes; unresolved reports escalate to admins after the configured grace period.</p>
    {error && <div className="auth-error" role="alert">{error}</div>}
    {success && <div className="complaint-success-message" role="status">{success}</div>}
    <form className="complaint-policy-form" onSubmit={save}>
      {categories.map(([category, label]) => <TextField key={category} label={`${label} · resolution hours`} type="number" min="1" max="720" step="1" value={policy.resolutionHours[category] ?? 24} onChange={(event) => setPolicy((current) => ({ ...current, resolutionHours: { ...current.resolutionHours, [category]: event.target.value } }))} required />)}
      <TextField label="Admin escalation after deadline (hours)" type="number" min="1" max="720" step="1" value={policy.escalationAfterHours ?? 24} onChange={(event) => setPolicy((current) => ({ ...current, escalationAfterHours: event.target.value }))} required />
      <div className="complaint-policy-actions"><Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save deadlines'}</Button></div>
    </form>
  </Card>
}

export default function ComplaintsPage() {
  const { user } = useAuth()
  const isStaff = ['admin', 'supervisor'].includes(user.role)
  const canReport = ['student', 'faculty'].includes(user.role)
  const [complaints, setComplaints] = useState([])
  const [notifications, setNotifications] = useState([])
  const [supervisors, setSupervisors] = useState([])
  const [summary, setSummary] = useState(null)
  const [pagination, setPagination] = useState(null)
  const [selected, setSelected] = useState(null)
  const [showCreate, setShowCreate] = useState(false)
  const [statusFilter, setStatusFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [page, setPage] = useState(1)

  async function loadComplaints(nextComplaint) {
    setLoading(true)
    setError('')
    try {
      const params = { page, limit: 20 }
      if (statusFilter === 'overdue') params.overdue = true
      else if (statusFilter !== 'all') params.status = statusFilter
      const [complaintResponse, notificationResponse] = await Promise.all([
        api.get('/complaints', { params }),
        api.get('/complaints/notifications'),
      ])
      setComplaints(complaintResponse.data.complaints)
      setSummary(complaintResponse.data.summary)
      setPagination(complaintResponse.data.pagination)
      setNotifications(notificationResponse.data.notifications)
      if (nextComplaint) setSelected(nextComplaint)
    } catch (requestError) {
      setError(getApiError(requestError))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { loadComplaints() }, [page, statusFilter])

  useEffect(() => {
    if (isStaff) api.get('/complaints/supervisors').then(({ data }) => setSupervisors(data.supervisors)).catch((requestError) => setError(getApiError(requestError)))
  }, [isStaff])

  const filteredComplaints = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return complaints
    return complaints.filter((complaint) => `${complaint.title} ${complaint.description} ${complaint.resource?.name} ${complaint.resource?.resourceId} ${complaint.reporter?.fullName}`.toLowerCase().includes(query))
  }, [complaints, search])

  async function openComplaint(complaint) {
    setError('')
    try {
      const { data } = await api.get(`/complaints/${complaint._id}`)
      setSelected(data.complaint)
    } catch (requestError) {
      setError(getApiError(requestError))
    }
  }

  async function markNotificationRead(notification) {
    try {
      await api.patch(`/complaints/notifications/${notification._id}/read`)
      await loadComplaints()
    } catch (requestError) {
      setError(getApiError(requestError))
    }
  }

  const roleHeading = user.role === 'student' ? 'My campus complaints'
    : user.role === 'faculty' ? 'Faculty hygiene reports'
      : user.role === 'supervisor' ? 'Supervisor complaint queue'
        : 'Campus complaint management'

  return (
    <div className="complaints-page">
      <div className="dashboard-welcome">
        <div><span className="section-kicker">CAMPUS HYGIENE REPORTING</span><h1>{roleHeading}</h1><p>{canReport ? 'Report a hygiene concern, follow every update, and confirm whether the resolution meets your expectations.' : 'Review reports, identify repeated issues, coordinate teams, and keep reporters informed.'}</p></div>
        {canReport && <Button onClick={() => setShowCreate(true)}><Send size={15} /> Report an issue</Button>}
      </div>

      {error && <div className="auth-error" role="alert">{error}</div>}
      {summary && <div className="complaint-metrics-grid">
        <Card><span>Open</span><b>{summary.open}</b></Card>
        <Card><span>Assigned</span><b>{summary.assigned}</b></Card>
        <Card><span>In progress</span><b>{summary.inProgress}</b></Card>
        <Card><span>Resolved</span><b>{summary.resolved}</b></Card>
        <Card className={summary.overdue ? 'complaint-metric-overdue' : ''}><span>Overdue</span><b>{summary.overdue}</b></Card>
      </div>}

      {notifications.length > 0 && <Card className="complaint-notifications-card">
        <div className="panel-heading"><div><span className="panel-eyebrow">{isStaff ? 'SUPERVISOR ALERTS' : 'REPORT UPDATES'}</span><h2><Bell size={16} /> Complaint notifications</h2></div><Badge tone="warning">{notifications.filter((notification) => !notification.readAt).length} unread</Badge></div>
        {notifications.slice(0, 5).map((notification) => <div className="complaint-notification" key={notification._id}>
          <span><b>{notification.message}</b><small>{new Date(notification.createdAt).toLocaleString()}</small></span>
          {!notification.readAt && <Button size="sm" variant="quiet" onClick={() => markNotificationRead(notification)}>Mark read</Button>}
          {notification.complaint && <Button size="sm" variant="outline" onClick={() => openComplaint({ _id: notification.complaint._id })}>Open report</Button>}
        </div>)}
      </Card>}

      {user.role === 'admin' && <ComplaintPolicyForm />}

      <Card className="complaint-list-card">
        <div className="complaint-list-heading"><div><span className="panel-eyebrow">{isStaff ? 'REPORT QUEUE' : 'REPORT HISTORY'}</span><h2>{isStaff ? 'Campus hygiene complaints' : 'Your reports'}</h2><p>{summary?.total ?? 0} complaints · {isStaff ? 'all reporters are visible only to authorized campus staff' : 'private to your account'}</p></div><Button size="sm" variant="outline" onClick={() => loadComplaints()} disabled={loading}><RotateCcw size={13} /> Refresh</Button></div>
        <div className="complaint-filters">
          <TextField label="Search reports" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search title, resource, or description" />
          <SelectField label="Filter by status" value={statusFilter} onChange={(event) => { setPage(1); setStatusFilter(event.target.value) }}>
            <option value="all">All statuses</option>
            <option value="open">Open</option><option value="assigned">Assigned</option><option value="in-progress">In progress</option><option value="resolved">Resolved</option><option value="closed">Closed</option><option value="overdue">Overdue</option>
          </SelectField>
        </div>
        {loading ? <div className="table-state" role="status">Loading campus complaints…</div> : filteredComplaints.length
          ? <div className="complaint-table-wrap"><table className="complaint-table">
            <thead><tr><th>Report</th>{isStaff && <th>Reporter</th>}<th>Status</th><th>Responsible team</th><th>Resolution deadline</th><th>Updates</th></tr></thead>
            <tbody>{filteredComplaints.map((complaint) => <tr key={complaint._id} onClick={() => openComplaint(complaint)} tabIndex="0" onKeyDown={(event) => { if (event.key === 'Enter') openComplaint(complaint) }}>
              <td><b>{complaint.title}</b><small>{complaint.resource?.name} · {complaint.resource?.resourceId}</small>{complaint.linkedComplaint && <em><Link2 size={12} /> Linked to an existing issue</em>}</td>
              {isStaff && <td>{complaint.reporter?.fullName || 'Campus reporter'}</td>}
              <td><Badge tone={statusTone(complaint.status, complaint.isOverdue)} dot>{complaint.isOverdue ? 'Overdue' : statusNames[complaint.status]}</Badge></td>
              <td>{complaint.assignedSupervisor?.fullName || 'Awaiting assignment'}{complaint.responsibleTeam && <small>{complaint.responsibleTeam}</small>}</td>
              <td>{new Date(complaint.resolutionDueAt).toLocaleString()}</td>
              <td><span className="complaint-update-count">{complaint.updates?.length || 0}</span></td>
            </tr>)}</tbody>
          </table></div>
          : <div className="complaint-empty-state"><span><ShieldCheck size={22} /></span><b>{canReport ? 'No complaints yet' : 'No reports match this view'}</b><p>{canReport ? 'Scan a resource QR code to submit the first campus hygiene report.' : 'Try another filter or return to the full complaint queue.'}</p>{canReport && <Button onClick={() => setShowCreate(true)}>Submit a complaint</Button>}</div>}
        <div className="complaint-pagination"><span>Page {page} of {pagination?.pages || 1} · {pagination?.total || 0} reports</span><div><Button size="sm" variant="outline" disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)}>Previous</Button><Button size="sm" variant="outline" disabled={!pagination || page >= pagination.pages || loading} onClick={() => setPage((value) => value + 1)}>Next</Button></div></div>
      </Card>

      <CreateComplaintModal open={showCreate} onClose={() => setShowCreate(false)} onCreated={async () => { setPage(1); setStatusFilter('all'); await loadComplaints() }} />
      {selected && <ComplaintDetails complaint={selected} user={user} supervisors={supervisors} onClose={() => setSelected(null)} onChanged={async (updated) => { await loadComplaints(updated) }} />}
    </div>
  )
}
