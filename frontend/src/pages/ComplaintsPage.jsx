import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Bell, Camera, Check, ChevronLeft, ChevronRight, Clock3, ImagePlus, Link2, MapPin, RotateCcw, Send, ShieldCheck, UserRound } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from '../context/AuthContext.jsx'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import Modal from '../components/ui/Modal.jsx'
import SelectField from '../components/ui/SelectField.jsx'
import TaskPhoto from '../components/tasks/TaskPhoto.jsx'
import TextField from '../components/ui/TextField.jsx'
import VoiceInput from '../components/ui/VoiceInput.jsx'
import { api, getApiError } from '../lib/api.js'
import { enqueueOfflineAction } from '../lib/offlineDb.js'
import {
  COMPLAINT_CATEGORY_ITEMS,
  COMPLAINT_STATUS_NAMES,
  COMPLAINT_STATUS_STEPS,
  complaintCategoryLabel,
} from '../lib/complaintCategories.js'

const ResourceQrScanner = lazy(() => import('../components/tasks/ResourceQrScanner.jsx'))

const categories = COMPLAINT_CATEGORY_ITEMS.map((item) => [item.key, item.label])
const statusNames = COMPLAINT_STATUS_NAMES
const statusSteps = COMPLAINT_STATUS_STEPS

function statusTone(status, overdue) {
  if (overdue) return 'warning'
  if (status === 'closed') return 'success'
  if (status === 'resolved') return 'teal'
  return 'neutral'
}

function ComplaintPhoto({ photo }) {
  return <TaskPhoto photo={{ ...photo, path: photo.url }} label="Complaint photo" />
}

function PlaceSummary({ resource, onChange }) {
  const location = resource.location || {}
  const lastCleanedText = resource.lastCleanedAt
    ? new Date(resource.lastCleanedAt).toLocaleString()
    : 'Not recorded yet'
  return (
    <div className="complaint-place-summary">
      <div className="complaint-place-header">
        <MapPin size={16} />
        <div>
          <b>{resource.name}</b>
          <small>{resource.type}</small>
        </div>
        {onChange && (
          <Button type="button" variant="quiet" size="sm" onClick={onChange}>Change</Button>
        )}
      </div>
      <dl className="complaint-place-grid">
        <div><dt>Building</dt><dd>{location.building || '—'}</dd></div>
        <div><dt>Block</dt><dd>{location.block || '—'}</dd></div>
        <div><dt>Floor</dt><dd>{location.floor || '—'}</dd></div>
        <div><dt>Room / Washroom</dt><dd>{location.room || resource.name}</dd></div>
        <div className="complaint-place-cleaned"><dt>Last cleaned</dt><dd>{lastCleanedText}</dd></div>
      </dl>
    </div>
  )
}

function CreateComplaintModal({ open, onClose, onCreated, initialResourceCode = '', initialCategory = '' }) {
  const { user } = useAuth()
  const [step, setStep] = useState(1)
  const [category, setCategory] = useState('')
  const [description, setDescription] = useState('')
  const [qrValue, setQrValue] = useState('')
  const [resource, setResource] = useState(null)
  const [allResources, setAllResources] = useState([])
  const [buildingId, setBuildingId] = useState('')
  const [floorId, setFloorId] = useState('')
  const [roomId, setRoomId] = useState('')
  const [showScanner, setShowScanner] = useState(false)
  const [photos, setPhotos] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [endorsementCandidates, setEndorsementCandidates] = useState([])
  const [endorsementLoading, setEndorsementLoading] = useState(false)

  useEffect(() => {
    if (!open) return
    setStep(1)
    setCategory(initialCategory || '')
    setDescription('')
    setQrValue('')
    setResource(null)
    setBuildingId('')
    setFloorId('')
    setRoomId('')
    setShowScanner(false)
    setPhotos([])
    setError('')
    setEndorsementCandidates([])

    let active = true
    api.get('/complaints/resources')
      .then(({ data }) => { if (active) setAllResources(data.resources || []) })
      .catch(() => {})

    if (initialResourceCode) {
      setBusy(true)
      api.get('/complaints/resources/resolve', { params: { resourceId: initialResourceCode } })
        .then(({ data }) => {
          if (!active) return
          setResource(data.resource)
          setQrValue(data.resource.resourceId)
          setStep(2)
        })
        .catch((requestError) => {
          if (active) setError(getApiError(requestError))
        })
        .finally(() => { if (active) setBusy(false) })
    }

    return () => { active = false }
  }, [open, initialResourceCode, initialCategory])

  useEffect(() => {
    if (!open || !resource || !category) {
      setEndorsementCandidates([])
      return undefined
    }
    let active = true
    setEndorsementLoading(true)
    api.get('/complaints/endorsement-candidates', { params: { resourceId: resource.resourceId, category } })
      .then(({ data }) => { if (active) setEndorsementCandidates(data.complaints) })
      .catch((requestError) => { if (active) setError(getApiError(requestError)) })
      .finally(() => { if (active) setEndorsementLoading(false) })
    return () => { active = false }
  }, [open, resource, category])

  const buildings = useMemo(
    () => allResources.filter((item) => item.type === 'building'),
    [allResources],
  )
  const floors = useMemo(() => {
    if (!buildingId) return []
    const blockIds = new Set(
      allResources
        .filter((item) => item.type === 'block' && item.parent === buildingId)
        .map((item) => item._id),
    )
    return allResources.filter((item) => item.type === 'floor' && blockIds.has(item.parent))
  }, [allResources, buildingId])
  const rooms = useMemo(() => {
    if (!floorId) return []
    return allResources.filter((item) => !['building', 'block', 'floor'].includes(item.type) && item.parent === floorId)
  }, [allResources, floorId])

  async function resolvePlace(params) {
    setShowScanner(false)
    setBusy(true)
    setError('')
    try {
      const { data } = await api.get('/complaints/resources/resolve', { params })
      setResource(data.resource)
      setQrValue(data.resource.resourceId)
      toast.success('Place identified.')
    } catch (requestError) {
      setResource(null)
      setError(getApiError(requestError))
    } finally {
      setBusy(false)
    }
  }

  function handleRoomSelect(selectedRoomId) {
    setRoomId(selectedRoomId)
    const selectedRoom = allResources.find((item) => item._id === selectedRoomId)
    if (selectedRoom) {
      resolvePlace({ resourceId: selectedRoom.resourceId })
    } else {
      setResource(null)
      setQrValue('')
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

  function appendVoiceText(spoken) {
    setDescription((current) => {
      const next = current.trim() ? `${current.trim()} ${spoken}` : spoken
      return next.slice(0, 2000)
    })
  }

  async function submit(event) {
    event.preventDefault()
    if (!resource) {
      setStep(1)
      setError('Scan a QR code or choose a place first.')
      return
    }
    if (!category) {
      setStep(2)
      setError('Choose a problem category first.')
      return
    }
    setBusy(true)
    setError('')

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      try {
        await enqueueOfflineAction({
          userId: user?.id,
          type: 'complaint',
          payload: {
            category,
            description,
            resourceId: qrValue || resource.resourceId,
          },
          photos: photos.map((file) => ({ name: file.name, type: file.type, blob: file })),
        })
        window.dispatchEvent(new Event('iswachh-queue-updated'))
        toast.success('Saved on phone, waiting to upload.')
        onClose()
      } catch {
        setError('Could not save this report offline. Please try again.')
      } finally {
        setBusy(false)
      }
      return
    }

    const formData = new FormData()
    formData.append('category', category)
    formData.append('description', description)
    formData.append('resourceId', qrValue || resource.resourceId)
    formData.append('actionAt', new Date().toISOString())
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

  async function endorse(candidate) {
    try {
      const { data } = await api.post(`/complaints/${candidate._id}/endorse`)
      setEndorsementCandidates((current) => current.map((item) => item._id === candidate._id
        ? { ...item, endorsementCount: data.endorsementCount, hasEndorsed: data.hasEndorsed }
        : item))
    } catch (requestError) {
      setError(getApiError(requestError))
    }
  }

  const reportSteps = [
    { number: 1, label: 'Place' },
    { number: 2, label: 'Problem' },
    { number: 3, label: 'Photo and Description' },
  ]

  return (
    <Modal open={open} onClose={onClose} title="Report a campus hygiene issue" className="admin-modal complaint-create-modal">
      <ol className="report-stepper" aria-label="Report steps">
        {reportSteps.map((item) => (
          <li
            key={item.number}
            className={step === item.number ? 'report-step-current' : step > item.number ? 'report-step-done' : ''}
          >
            <span>{step > item.number ? <Check size={12} /> : item.number}</span>
            <small>{item.label}</small>
          </li>
        ))}
      </ol>

      {error && <div className="auth-error" role="alert">{error}</div>}

      <form className="complaint-form" onSubmit={submit}>
        {step === 1 && (
          <section className="complaint-form-step">
            <div className="report-step-title">
              <b>Where is the problem?</b>
              <small>Scan the QR code on the wall, or choose the place below.</small>
            </div>
            {resource ? (
              <PlaceSummary
                resource={resource}
                onChange={() => {
                  setResource(null)
                  setQrValue('')
                  setRoomId('')
                }}
              />
            ) : (
              <>
                {showScanner ? (
                  <Suspense fallback={<div className="table-state" role="status">Loading camera scanner…</div>}>
                    <ResourceQrScanner
                      onScan={(value) => resolvePlace({ qrValue: value })}
                      onClose={() => setShowScanner(false)}
                    />
                  </Suspense>
                ) : (
                  <Button type="button" size="lg" className="report-scan-btn" onClick={() => setShowScanner(true)}>
                    <Camera size={18} /> Scan QR code
                  </Button>
                )}

                <div className="report-divider"><span>OR CHOOSE PLACE</span></div>

                <div className="report-place-dropdowns">
                  <SelectField
                    label="Building"
                    value={buildingId}
                    onChange={(event) => {
                      setBuildingId(event.target.value)
                      setFloorId('')
                      setRoomId('')
                      setResource(null)
                    }}
                  >
                    <option value="">Choose building</option>
                    {buildings.map((item) => (
                      <option key={item._id} value={item._id}>{item.name}</option>
                    ))}
                  </SelectField>
                  <SelectField
                    label="Floor"
                    value={floorId}
                    onChange={(event) => {
                      setFloorId(event.target.value)
                      setRoomId('')
                      setResource(null)
                    }}
                    disabled={!buildingId}
                  >
                    <option value="">Choose floor</option>
                    {floors.map((item) => (
                      <option key={item._id} value={item._id}>{item.name}</option>
                    ))}
                  </SelectField>
                  <SelectField
                    label="Room / Washroom"
                    value={roomId}
                    onChange={(event) => handleRoomSelect(event.target.value)}
                    disabled={!floorId}
                  >
                    <option value="">Choose room</option>
                    {rooms.map((item) => (
                      <option key={item._id} value={item._id}>{item.name}</option>
                    ))}
                  </SelectField>
                </div>
              </>
            )}

            <div className="modal-actions">
              <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
              <Button type="button" onClick={() => setStep(2)} disabled={!resource || busy}>
                Next <ChevronRight size={15} />
              </Button>
            </div>
          </section>
        )}

        {step === 2 && (
          <section className="complaint-form-step">
            {resource && <PlaceSummary resource={resource} onChange={() => setStep(1)} />}
            <div className="report-step-title">
              <b>What is the problem?</b>
              <small>Tap the issue that best matches what you see.</small>
            </div>
            <div className="category-tile-grid" role="radiogroup" aria-label="Problem category">
              {COMPLAINT_CATEGORY_ITEMS.map((item) => {
                const Icon = item.icon
                const selected = category === item.key
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`category-tile ${selected ? 'category-tile-selected' : ''}`}
                    onClick={() => setCategory(item.key)}
                  >
                    <span className="category-tile-icon"><Icon size={20} /></span>
                    <span>{item.label}</span>
                  </button>
                )
              })}
            </div>

            {resource && category && (
              <section className="complaint-endorsement-list" aria-label="Similar open complaints">
                <h4>Already reported at this place</h4>
                {endorsementLoading ? (
                  <p role="status">Finding open reports…</p>
                ) : endorsementCandidates.length ? (
                  endorsementCandidates.map((candidate) => (
                    <div key={candidate._id}>
                      <span>
                        <b>{candidate.title}</b>
                        <small>{candidate.endorsementCount} people see this too</small>
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={candidate.hasEndorsed}
                        onClick={() => endorse(candidate)}
                      >
                        {candidate.hasEndorsed ? 'Supported' : '+1 I see this too'}
                      </Button>
                    </div>
                  ))
                ) : (
                  <p>No other open report matches this place and category.</p>
                )}
              </section>
            )}

            <div className="modal-actions">
              <Button type="button" variant="outline" onClick={() => setStep(1)}>
                <ChevronLeft size={15} /> Back
              </Button>
              <Button type="button" onClick={() => setStep(3)} disabled={!category}>
                Next <ChevronRight size={15} />
              </Button>
            </div>
          </section>
        )}

        {step === 3 && (
          <section className="complaint-form-step">
            <div className="report-summary-chip">
              <MapPin size={14} />
              <span>{resource?.name}</span>
              <span className="report-summary-dot">·</span>
              <span>{complaintCategoryLabel(category)}</span>
            </div>

            <label className="complaint-photo-upload">
              <ImagePlus size={17} />
              <span>
                <b>Add photo (optional)</b>
                <small>{photos.length ? photos.map((photo) => photo.name).join(', ') : 'Up to 3 JPEG, PNG, or WebP photos · 4 MB each'}</small>
              </span>
              <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={choosePhotos} />
            </label>

            <label className="field">
              <span className="field-label">Description</span>
              <textarea
                className="input complaint-description-input"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                minLength={10}
                maxLength={2000}
                rows={4}
                placeholder="Describe what you noticed and where in the space it is."
                required
              />
              <span className="field-hint">10–2,000 characters · You can type or use voice below.</span>
            </label>

            <VoiceInput disabled={busy} onInsert={appendVoiceText} />

            <div className="modal-actions">
              <Button type="button" variant="outline" onClick={() => setStep(2)} disabled={busy}>
                <ChevronLeft size={15} /> Back
              </Button>
              <Button type="submit" disabled={busy || !category || description.trim().length < 10}>
                {busy ? 'Submitting…' : 'Submit report'} <Send size={14} />
              </Button>
            </div>
          </section>
        )}
      </form>
    </Modal>
  )
}

function ComplaintDetails({ complaint, user, supervisors, onChanged, onClose }) {
  const [supervisorId, setSupervisorId] = useState(user.role === 'supervisor' ? user.id : complaint.assignedSupervisor?._id || '')
  const [contractorId, setContractorId] = useState(complaint.assignedContractor?._id || '')
  const [contractors, setContractors] = useState([])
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
    setContractorId(complaint.assignedContractor?._id || '')
  }, [complaint._id, complaint.assignedContractor?._id])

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

  useEffect(() => {
    if (!canManage || !['open', 'assigned'].includes(complaint.status)) return undefined
    let active = true
    api.get(`/complaints/${complaint._id}/contractors`)
      .then(({ data }) => { if (active) setContractors(data.contractors) })
      .catch((requestError) => { if (active) setError(getApiError(requestError)) })
    return () => { active = false }
  }, [canManage, complaint._id, complaint.status])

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
      contractorId,
      responsibleTeam: teamName,
    }, 'Complaint assignment saved.')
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
      <ol className="complaint-status-stepper" aria-label="Complaint status">
        {statusSteps.map((status, index) => {
          const currentIndex = statusSteps.indexOf(complaint.status)
          return <li className={index < currentIndex ? 'step-complete' : index === currentIndex ? 'step-current' : ''} key={status}>
            <span>{index < currentIndex ? '✓' : index + 1}</span><small>{statusNames[status]}</small>
          </li>
        })}
      </ol>
      <div className="complaint-detail-meta">
        <span><MapPin size={14} /> {complaint.resource?.name} · {complaint.resource?.resourceId}</span>
        <span><Clock3 size={14} /> Due {new Date(complaint.resolutionDueAt).toLocaleString()}</span>
        <span><UserRound size={14} /> {isStaff ? `Reported by ${complaint.reporter?.fullName || 'Campus member'}` : complaint.assignedSupervisor ? `Assigned to ${complaint.assignedSupervisor.fullName}` : 'Awaiting supervisor assignment'}</span>
        {complaint.responsibleTeam && <span><ShieldCheck size={14} /> {complaint.responsibleTeam}</span>}
      </div>
      <p className="complaint-detail-description">{complaint.description}</p>
      {complaint.linkedComplaint && <div className="complaint-linked-note"><Link2 size={15} /> Linked to existing issue <b>{complaint.linkedComplaint.title}</b> · {statusNames[complaint.linkedComplaint.status]}</div>}

      {complaint.photos?.length > 0 && complaint.linkedTask?.latestSubmission?.status !== 'verified' && <section className="complaint-detail-section"><h4>Before (student report)</h4><div className="task-photo-grid">{complaint.photos.map((photo) => <ComplaintPhoto key={photo.filename} photo={photo} />)}</div></section>}
      {complaint.linkedTask?.latestSubmission?.status === 'verified' && <section className="complaint-detail-section complaint-result-evidence">
        <h4>Cleaning result</h4>
        <div className={`task-evidence-columns ${complaint.photos?.length ? '' : 'task-evidence-columns-single'}`}>
          {complaint.photos?.length > 0 && <section className="task-evidence-group"><h3>Before (student report)</h3><div className="task-photo-grid">{complaint.photos.map((photo) => <ComplaintPhoto key={photo.filename} photo={photo} />)}</div></section>}
          <section className="task-evidence-group"><h3>After (supervisor approved)</h3><div className="task-photo-grid">{complaint.linkedTask.latestSubmission.afterPhotos.map((photo) => <TaskPhoto key={photo.filename} photo={photo} label="Approved after photo" />)}</div></section>
        </div>
      </section>}

      {canManage && !complaint.linkedComplaint && complaint.potentialDuplicates?.length > 0 && <section className="complaint-detail-section">
        <h4><Link2 size={14} /> Similar open reports at this resource</h4>
        <div className="complaint-duplicate-list">{complaint.potentialDuplicates.map((candidate) => <div key={candidate._id}>
          <span><b>{candidate.title}</b><small>{candidate.reporter?.fullName || 'Campus reporter'} · {candidate.similarity}% description similarity</small></span>
          <Button size="sm" variant="outline" onClick={() => linkDuplicate(candidate._id)} disabled={busy}>Link report</Button>
        </div>)}</div>
      </section>}

      {canManage && ['open', 'assigned'].includes(complaint.status) && <form className="complaint-staff-form" onSubmit={assign}>
        <h4>Assign contractor and supervisor</h4>
        {user.role === 'admin'
          ? <SelectField label="Active supervisor" value={supervisorId} onChange={(event) => setSupervisorId(event.target.value)} required>
            <option value="">Choose a supervisor</option>{supervisors.map((supervisor) => <option key={supervisor._id} value={supervisor._id}>{supervisor.fullName} · {supervisor.email}</option>)}
          </SelectField>
          : <p className="complaint-assignment-owner">This report will be assigned to you as the responsible supervisor.</p>}
        <TextField label="Responsible team (optional)" value={teamName} onChange={(event) => setTeamName(event.target.value)} maxLength={100} placeholder="e.g. Campus plumbing team" />
        <SelectField label="Eligible contractor for this place" value={contractorId} onChange={(event) => setContractorId(event.target.value)} required>
          <option value="">Choose a contractor</option>{contractors.map((contractor) => <option key={contractor._id} value={contractor._id}>{contractor.fullName} · {contractor.email}</option>)}
        </SelectField>
        <Button type="submit" disabled={busy || !contractorId || (user.role === 'admin' && !supervisorId)}>{busy ? 'Saving…' : complaint.status === 'assigned' ? 'Update assignment' : 'Assign complaint'}</Button>
      </form>}

      {canManage && complaint.status === 'assigned' && <p className="complaint-assignment-owner">The worker will start this complaint after scanning the place QR code.</p>}
      {canManage && complaint.status === 'in-progress' && <p className="complaint-assignment-owner">The complaint can be resolved after a supervisor approves the worker’s after photo.</p>}
      {canManage && ['open', 'assigned', 'in-progress'].includes(complaint.status) && <form className="complaint-progress-form" onSubmit={submitUpdate}>
        <TextField label="Progress update for the reporter" value={message} onChange={(event) => setMessage(event.target.value)} minLength={5} maxLength={500} placeholder="Share a brief update about the work." />
        <Button type="submit" variant="outline" disabled={busy || message.trim().length < 5}><Send size={14} /> Add update</Button>
      </form>}

      {isReporter && complaint.status === 'resolved' && <form className="complaint-feedback-form" onSubmit={confirmResolution}>
        <h4>Is the issue resolved to your satisfaction?</h4>
        <div className="complaint-rating-fields">
          <SelectField label="Cleanliness rating" value={rating} onChange={(event) => setRating(event.target.value)} required>
            <option value="">Rate the cleaned area</option><option value="5">5 · 😍 Excellent</option><option value="4">4 · 🙂 Good</option><option value="3">3 · 😐 Acceptable</option><option value="2">2 · 🙁 Needs more attention</option><option value="1">1 · 😞 Unsatisfactory</option>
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
  const [searchParams, setSearchParams] = useSearchParams()
  const isStaff = ['admin', 'supervisor'].includes(user.role)
  const isTaskRole = ['contractor', 'worker'].includes(user.role)
  const canReport = ['student', 'faculty'].includes(user.role)
  const [complaints, setComplaints] = useState([])
  const [notifications, setNotifications] = useState([])
  const [supervisors, setSupervisors] = useState([])
  const [summary, setSummary] = useState(null)
  const [pagination, setPagination] = useState(null)
  const [selected, setSelected] = useState(null)
  const [showCreate, setShowCreate] = useState(false)
  const [initialResourceCode, setInitialResourceCode] = useState('')
  const [initialCategory, setInitialCategory] = useState('')
  const filterKey = `iswachh-complaint-filters-${user.role}`
  const savedFilters = (() => {
    try { return JSON.parse(sessionStorage.getItem(filterKey) || '{}') } catch { return {} }
  })()
  const [statusFilter, setStatusFilter] = useState(() => searchParams.get('status') || savedFilters.statusFilter || 'all')
  const [search, setSearch] = useState(() => searchParams.get('search') || savedFilters.search || '')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [page, setPage] = useState(1)

  useEffect(() => {
    try {
      sessionStorage.setItem(filterKey, JSON.stringify({ statusFilter, search }))
    } catch {
      // Ignore storage errors
    }
  }, [filterKey, statusFilter, search])

  useEffect(() => {
    const statusParam = searchParams.get('status')
    const searchParam = searchParams.get('search')
    const viewParam = searchParams.get('view')
    const resourceParam = searchParams.get('resource') || ''
    const categoryParam = searchParams.get('category') || ''
    const actionParam = searchParams.get('action') || ''
    let dirty = false
    const next = new URLSearchParams(searchParams)

    if (statusParam) {
      setStatusFilter(statusParam)
      setPage(1)
      next.delete('status')
      dirty = true
    }
    if (searchParam !== null) {
      setSearch(searchParam)
      next.delete('search')
      dirty = true
    }
    if (viewParam === 'notifications') {
      requestAnimationFrame(() => {
        document.getElementById('complaint-notifications-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      })
      next.delete('view')
      dirty = true
    }
    if (canReport && (resourceParam || categoryParam || actionParam === 'report')) {
      setInitialResourceCode(resourceParam)
      setInitialCategory(categoryParam)
      setShowCreate(true)
      next.delete('resource')
      next.delete('category')
      next.delete('action')
      dirty = true
    }
    if (dirty) setSearchParams(next, { replace: true })
  }, [canReport, searchParams, setSearchParams])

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
        : user.role === 'contractor' ? 'Contractor complaint assignments'
          : user.role === 'worker' ? 'My complaint tasks'
            : 'Campus complaint management'

  return (
    <div className="complaints-page">
      <div className="dashboard-welcome">
        <div><span className="section-kicker">CAMPUS HYGIENE REPORTING</span><h1>{roleHeading}</h1><p>{canReport ? 'Report a hygiene concern, follow every update, and confirm whether the resolution meets your expectations.' : isTaskRole ? 'View complaint information and photos only for work assigned to you.' : 'Review reports, identify repeated issues, coordinate teams, and keep reporters informed.'}</p></div>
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

      {notifications.length > 0 && <Card className="complaint-notifications-card" id="complaint-notifications-section">
        <div className="panel-heading"><div><span className="panel-eyebrow">{isStaff ? 'SUPERVISOR ALERTS' : isTaskRole ? 'ASSIGNED COMPLAINTS' : 'REPORT UPDATES'}</span><h2><Bell size={16} /> Complaint notifications</h2></div><Badge tone="warning">{notifications.filter((notification) => !notification.readAt).length} unread</Badge></div>
        {notifications.slice(0, 5).map((notification) => <div className="complaint-notification" key={notification._id}>
          <span><b>{notification.message}</b><small>{new Date(notification.createdAt).toLocaleString()}</small></span>
          {!notification.readAt && <Button size="sm" variant="quiet" onClick={() => markNotificationRead(notification)}>Mark read</Button>}
          {notification.complaint && <Button size="sm" variant="outline" onClick={() => openComplaint({ _id: notification.complaint._id })}>Open report</Button>}
        </div>)}
      </Card>}

      {user.role === 'admin' && <ComplaintPolicyForm />}

      <Card className="complaint-list-card">
        <div className="complaint-list-heading"><div><span className="panel-eyebrow">{isStaff ? 'REPORT QUEUE' : isTaskRole ? 'ASSIGNED WORK' : 'REPORT HISTORY'}</span><h2>{isStaff ? 'Campus hygiene complaints' : isTaskRole ? 'Assigned complaints' : 'Your reports'}</h2><p>{summary?.total ?? 0} complaints · {isStaff ? 'all reporters are visible only to authorized campus staff' : isTaskRole ? 'limited to your assigned complaint tasks' : 'private to your account'}</p></div><Button size="sm" variant="outline" onClick={() => loadComplaints()} disabled={loading}><RotateCcw size={13} /> Refresh</Button></div>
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

      <CreateComplaintModal
        open={showCreate}
        onClose={() => {
          setShowCreate(false)
          setInitialResourceCode('')
          setInitialCategory('')
        }}
        initialResourceCode={initialResourceCode}
        initialCategory={initialCategory}
        onCreated={async () => { setPage(1); setStatusFilter('all'); await loadComplaints() }}
      />
      {selected && <ComplaintDetails complaint={selected} user={user} supervisors={supervisors} onClose={() => setSelected(null)} onChanged={async (updated) => { await loadComplaints(updated) }} />}
    </div>
  )
}
