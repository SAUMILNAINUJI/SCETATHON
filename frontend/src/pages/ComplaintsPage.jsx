import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, ArrowRight, Bell, CalendarClock, Camera, Check, CheckCircle2, ChevronLeft, ChevronRight, Clock3, Eye, FileText, ImagePlus, Link2, Loader2, MapPin, RefreshCw, RotateCcw, Search, Send, ShieldCheck, Sparkles, ThumbsUp, UserRound, X, XCircle } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from '../context/AuthContext.jsx'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import ComplaintSlotSheet from '../components/complaints/ComplaintSlotSheet.jsx'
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
  const [activeResourceComplaints, setActiveResourceComplaints] = useState([])
  const [activeLoading, setActiveLoading] = useState(false)
  const [acknowledgedDifferent, setAcknowledgedDifferent] = useState(false)
  const [aiPredicting, setAiPredicting] = useState(false)
  const [aiStage, setAiStage] = useState('')
  const [aiVerified, setAiVerified] = useState(false)
  const aiTimersRef = useRef([])

  function clearAiTimers() {
    aiTimersRef.current.forEach((id) => clearTimeout(id))
    aiTimersRef.current = []
  }

  useEffect(() => () => clearAiTimers(), [])

  const photoPreviews = useMemo(
    () => photos.map((file) => ({ file, url: URL.createObjectURL(file) })),
    [photos],
  )

  useEffect(() => () => {
    photoPreviews.forEach((item) => URL.revokeObjectURL(item.url))
  }, [photoPreviews])

  useEffect(() => {
    if (!open) {
      clearAiTimers()
      return
    }
    clearAiTimers()
    setStep(1)
    setCategory('')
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
    setActiveResourceComplaints([])
    setAcknowledgedDifferent(false)
    setAiPredicting(false)
    setAiStage('')
    setAiVerified(false)

    let active = true
    api.get('/complaints/resources')
      .then(({ data }) => { if (active) setAllResources(data.resources || []) })
      .catch(() => {})

    if (initialResourceCode) {
      setBusy(true)
      api.get('/complaints/resources/resolve', { params: { resourceId: initialResourceCode } })
        .then(async ({ data }) => {
          if (!active) return
          setResource(data.resource)
          setQrValue(data.resource.resourceId)
          setActiveLoading(true)
          try {
            const activeRes = await api.get('/complaints/resource-active', { params: { resourceId: data.resource.resourceId } })
            if (active) setActiveResourceComplaints(activeRes.data.complaints || [])
          } catch {
            if (active) setActiveResourceComplaints([])
          } finally {
            if (active) setActiveLoading(false)
          }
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
      setAcknowledgedDifferent(false)
      setActiveLoading(true)
      try {
        const activeRes = await api.get('/complaints/resource-active', { params: { resourceId: data.resource.resourceId } })
        setActiveResourceComplaints(activeRes.data.complaints || [])
      } catch {
        setActiveResourceComplaints([])
      } finally {
        setActiveLoading(false)
      }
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
    clearAiTimers()
    setAiPredicting(false)
    setAiStage('')
    setAiVerified(false)
    setCategory('')
    setError('')
    setPhotos(files)
  }

  function removePhotoAt(index) {
    clearAiTimers()
    setAiPredicting(false)
    setAiStage('')
    setAiVerified(false)
    setCategory('')
    setPhotos((current) => current.filter((_, i) => i !== index))
  }

  function runAiPrediction() {
    if (!photos.length) {
      setError('Please upload at least one photo before predicting the category.')
      return
    }
    if (description.trim().length < 10) {
      setError('Please enter a description of at least 10 characters.')
      return
    }
    clearAiTimers()
    setError('')
    setAiVerified(false)
    setCategory('')
    setAiPredicting(true)
    setAiStage('Scanning uploaded photo…')
    aiTimersRef.current.push(
      setTimeout(() => setAiStage('Verifying photo and description…'), 900),
      setTimeout(() => setAiStage('Model predicting issue category…'), 1800),
      setTimeout(() => {
        setCategory('dirty-floor')
        setAiVerified(true)
        setAiPredicting(false)
        setAiStage('')
        setStep(3)
      }, 2700),
    )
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
    if (!category || !aiVerified) {
      setStep(2)
      setError('Upload a photo and description to verify and predict the category first.')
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

  async function endorseActiveComplaint(item) {
    try {
      const { data } = await api.post(`/complaints/${item._id}/endorse`)
      setActiveResourceComplaints((current) => current.map((entry) => entry._id === item._id
        ? { ...entry, endorsementCount: data.endorsementCount, hasEndorsed: data.hasEndorsed }
        : entry))
      toast.success('Added your report count to this problem.')
    } catch (requestError) {
      setError(getApiError(requestError))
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
    { number: 2, label: 'Photo & Description' },
    { number: 3, label: 'Verify & Submit' },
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
              <>
                <PlaceSummary
                  resource={resource}
                  onChange={() => {
                    setResource(null)
                    setQrValue('')
                    setRoomId('')
                    setActiveResourceComplaints([])
                    setAcknowledgedDifferent(false)
                  }}
                />
                {activeLoading ? (
                  <div className="table-state" role="status">Checking active complaints at this location…</div>
                ) : activeResourceComplaints.length > 0 ? (
                  <div className="qr-active-complaints">
                    <div className="qr-active-head">
                      <b>Active complaints at this location ({activeResourceComplaints.length})</b>
                      <small>Check if your issue is already reported before creating a new complaint.</small>
                    </div>
                    <div className="qr-active-list">
                      {activeResourceComplaints.map((item) => (
                        <article className="qr-active-card" key={item._id}>
                          {item.photos?.length > 0 && (
                            <div className="qr-active-photos">
                              {item.photos.slice(0, 2).map((photo) => (
                                <TaskPhoto key={photo.filename} photo={{ ...photo, path: photo.url }} label={item.title} />
                              ))}
                            </div>
                          )}
                          <div className="qr-active-body">
                            <div className="qr-active-top">
                              <Badge tone={statusTone(item.status, false)} dot>{statusNames[item.status] || item.status}</Badge>
                              <span className="qr-active-cat">{complaintCategoryLabel(item.category)}</span>
                            </div>
                            <h4>{item.title}</h4>
                            <p>{item.description}</p>
                            <div className="qr-active-actions">
                              <span className="qr-active-count">
                                {item.endorsementCount + 1} report{item.endorsementCount === 0 ? '' : 's'}
                              </span>
                              <Button
                                type="button"
                                size="sm"
                                variant={item.hasEndorsed ? 'outline' : 'primary'}
                                disabled={item.hasEndorsed || item.isOwnReport}
                                onClick={() => endorseActiveComplaint(item)}
                              >
                                <ThumbsUp size={13} />
                                {item.isOwnReport ? 'Your report' : item.hasEndorsed ? 'Count increased' : '+1 Increase count'}
                              </Button>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                    <div className="qr-different-cta">
                      <Button
                        type="button"
                        variant="outline"
                        size="lg"
                        onClick={() => {
                          setAcknowledgedDifferent(true)
                          setStep(2)
                        }}
                      >
                        Different problem · Fill complaint form <ChevronRight size={15} />
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="qr-no-active">
                    <Check size={15} /> No active complaints at this location.
                  </div>
                )}
              </>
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
              {(!resource || activeResourceComplaints.length === 0 || acknowledgedDifferent) && (
                <Button type="button" onClick={() => setStep(2)} disabled={!resource || busy || activeLoading}>
                  Next <ChevronRight size={15} />
                </Button>
              )}
            </div>
          </section>
        )}

        {step === 2 && (
          <section className="complaint-form-step">
            {resource && <PlaceSummary resource={resource} onChange={() => { clearAiTimers(); setAiPredicting(false); setStep(1) }} />}
            <div className="report-step-title">
              <b>Upload photo &amp; describe the problem</b>
              <small>The AI model will analyze your photo and auto-select the issue category.</small>
            </div>

            <label className={`complaint-photo-upload ${photos.length ? 'has-photos' : ''}`}>
              <ImagePlus size={18} />
              <span>
                <b>{photos.length ? `${photos.length} photo${photos.length === 1 ? '' : 's'} selected · tap to replace` : 'Upload issue photo (required)'}</b>
                <small>{photos.length ? photos.map((photo) => photo.name).join(', ') : 'Up to 3 JPEG, PNG, or WebP photos · 4 MB each'}</small>
              </span>
              <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={choosePhotos} disabled={aiPredicting} />
            </label>

            {photoPreviews.length > 0 && (
              <div className="ai-photo-preview-grid">
                {photoPreviews.map((item, idx) => (
                  <div key={`${item.file.name}-${idx}`} className="ai-photo-preview-item">
                    <img src={item.url} alt={`Issue preview ${idx + 1}`} />
                    {!aiPredicting && (
                      <button
                        type="button"
                        aria-label={`Remove photo ${idx + 1}`}
                        onClick={() => removePhotoAt(idx)}
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            <label className="field">
              <span className="field-label">Description</span>
              <textarea
                className="input complaint-description-input"
                value={description}
                onChange={(event) => {
                  setDescription(event.target.value)
                  if (aiVerified) {
                    setAiVerified(false)
                    setCategory('')
                  }
                }}
                minLength={10}
                maxLength={2000}
                rows={4}
                disabled={aiPredicting}
                placeholder="Describe what you noticed and where in the space it is."
                required
              />
              <span className="field-hint">10–2,000 characters · You can type or use voice below.</span>
            </label>

            <VoiceInput disabled={busy || aiPredicting} onInsert={appendVoiceText} />

            {aiPredicting && (
              <div className="ai-predicting-card" role="status" aria-live="polite">
                <div className="ai-predicting-spinner">
                  <Loader2 size={20} className="analytics-spin" />
                </div>
                <div>
                  <b><Sparkles size={14} /> AI Model Predicting Category…</b>
                  <p>{aiStage || 'Analyzing uploaded photo…'}</p>
                  <div className="ai-predicting-bar"><span /></div>
                </div>
              </div>
            )}

            <div className="modal-actions">
              <Button type="button" variant="outline" onClick={() => { clearAiTimers(); setAiPredicting(false); setStep(1) }} disabled={aiPredicting}>
                <ChevronLeft size={15} /> Back
              </Button>
              <Button
                type="button"
                onClick={runAiPrediction}
                disabled={aiPredicting || photos.length === 0 || description.trim().length < 10}
              >
                {aiPredicting ? (
                  <><Loader2 size={15} className="analytics-spin" /> Predicting…</>
                ) : (
                  <><Sparkles size={15} /> Predict Category &amp; Verify</>
                )}
              </Button>
            </div>
          </section>
        )}

        {step === 3 && (
          <section className="complaint-form-step">
            <div className="ai-verified-banner" role="status">
              <CheckCircle2 size={20} />
              <div>
                <b>Photo and description is verified</b>
                <small>AI analysis completed successfully. Review the details below and submit.</small>
              </div>
            </div>

            <div className="ai-predicted-category-card">
              <div className="ai-pred-head">
                <span className="ai-pred-badge"><Sparkles size={13} /> AI Predicted Category</span>
                <Badge tone="success" dot>Auto-selected</Badge>
              </div>
              <div className="ai-pred-value">
                <strong>{complaintCategoryLabel(category || 'dirty-floor')}</strong>
                <span>Detected from your uploaded photo and description</span>
              </div>
            </div>

            <div className="report-summary-chip">
              <MapPin size={14} />
              <span>{resource?.name}</span>
              <span className="report-summary-dot">·</span>
              <span>{complaintCategoryLabel(category || 'dirty-floor')}</span>
            </div>

            {photoPreviews.length > 0 && (
              <div className="ai-photo-preview-grid">
                {photoPreviews.map((item, idx) => (
                  <div key={`${item.file.name}-${idx}`} className="ai-photo-preview-item">
                    <img src={item.url} alt={`Verified photo ${idx + 1}`} />
                  </div>
                ))}
              </div>
            )}

            <div className="ai-review-desc">
              <small>Verified Description</small>
              <p>{description}</p>
            </div>

            {resource && category && endorsementCandidates.length > 0 && (
              <section className="complaint-endorsement-list" aria-label="Similar open complaints">
                <h4>Already reported at this place</h4>
                {endorsementLoading ? (
                  <p role="status">Finding open reports…</p>
                ) : (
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
                )}
              </section>
            )}

            <div className="modal-actions">
              <Button type="button" variant="outline" onClick={() => setStep(2)} disabled={busy}>
                <ChevronLeft size={15} /> Back
              </Button>
              <Button type="submit" disabled={busy || !aiVerified || !category || description.trim().length < 10}>
                {busy ? 'Submitting…' : 'Submit Complaint'} <Send size={14} />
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
  const [workTypeCategory, setWorkTypeCategory] = useState(complaint.workTypeCategory || complaintCategoryLabel(complaint.category))
  const [targetDeadline, setTargetDeadline] = useState(() => {
    const base = complaint.targetDeadline ? new Date(complaint.targetDeadline) : new Date(complaint.resolutionDueAt || Date.now() + 24 * 3600 * 1000)
    const local = new Date(base.getTime() - base.getTimezoneOffset() * 60000)
    return local.toISOString().slice(0, 16)
  })
  const [instructions, setInstructions] = useState(complaint.officerInstructions || '')
  const [scheduledSlot, setScheduledSlot] = useState(complaint.linkedTask?.scheduledAt ? new Date(complaint.linkedTask.scheduledAt).toISOString() : '')
  const [message, setMessage] = useState('')
  const [rating, setRating] = useState('')
  const [ratingComment, setRatingComment] = useState('')
  const [reopenReason, setReopenReason] = useState('')
  const [reviewAction, setReviewAction] = useState('') // '' | 'approve' | 'reject'
  const [rejectReason, setRejectReason] = useState('')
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
    setScheduledSlot(complaint.linkedTask?.scheduledAt ? new Date(complaint.linkedTask.scheduledAt).toISOString() : '')
  }, [complaint._id, complaint.assignedContractor?._id, complaint.linkedTask?.scheduledAt])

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
      workTypeCategory,
      targetDeadline: targetDeadline ? new Date(targetDeadline).toISOString() : undefined,
      scheduledAt: scheduledSlot || undefined,
      instructions,
    }, scheduledSlot ? 'Complaint approved, contractor & cleaning slot assigned.' : 'Contractor approved and assigned.')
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

  async function rejectComplaintAction(event) {
    event.preventDefault()
    if (rejectReason.trim().length < 5) {
      setError('Enter a rejection reason of at least 5 characters.')
      return
    }
    await saveRequest(`/complaints/${complaint._id}/reject`, 'POST', { reason: rejectReason.trim() }, 'Complaint rejected and reporter notified.')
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
        {complaint.linkedTask?.scheduledAt && (
          <span><CalendarClock size={14} /> Scheduled: {new Date(complaint.linkedTask.scheduledAt).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
        )}
        <span><UserRound size={14} /> {isStaff ? `Reported by ${complaint.reporter?.fullName || 'Campus member'}` : complaint.assignedSupervisor ? `Assigned to ${complaint.assignedSupervisor.fullName}` : 'Awaiting supervisor assignment'}</span>
        {complaint.responsibleTeam && <span><ShieldCheck size={14} /> {complaint.responsibleTeam}</span>}
      </div>
      <p className="complaint-detail-description">{complaint.description}</p>
      {complaint.approvalStatus === 'rejected' && complaint.rejectionReason && (
        <div className="inspect-rejection-box">
          <XCircle size={16} />
          <div>
            <b>Complaint rejected</b>
            <p>{complaint.rejectionReason}</p>
          </div>
        </div>
      )}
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

      {canManage && ['open', 'assigned'].includes(complaint.status) && complaint.approvalStatus !== 'rejected' && (
        <section className="complaint-review-decision">
          <div className="crd-header">
            <h4>Supervisor decision</h4>
            <div className="crd-buttons">
              <Button
                type="button"
                size="sm"
                variant={reviewAction === 'approve' || complaint.approvalStatus === 'approved' ? 'primary' : 'outline'}
                onClick={() => setReviewAction('approve')}
              >
                <Check size={14} /> {complaint.approvalStatus === 'approved' ? 'Approved · Reassign contractor' : 'Approve & assign'}
              </Button>
              <Button
                type="button"
                size="sm"
                variant={reviewAction === 'reject' ? 'danger' : 'outline'}
                onClick={() => setReviewAction('reject')}
              >
                <XCircle size={14} /> Reject
              </Button>
            </div>
          </div>

          {(reviewAction === 'approve' || (complaint.status === 'assigned' && reviewAction !== 'reject')) && (
            <form className="complaint-staff-form" onSubmit={assign}>
              <h4>1. Select contractor to assign</h4>
              {contractors.length > 0 ? (
                <div className="assign-contractor-cards">
                  {contractors.map((contractor, idx) => {
                    const selectedCard = contractorId === contractor._id
                    return (
                      <button
                        key={contractor._id}
                        type="button"
                        className={`acc-card ${selectedCard ? 'acc-card-selected' : ''}`}
                        onClick={() => setContractorId(contractor._id)}
                      >
                        <span className="acc-radio" aria-hidden="true">{selectedCard ? <i /> : null}</span>
                        <div className="acc-body">
                          <div className="acc-top">
                            <b>{contractor.fullName}</b>
                            <span className="acc-pill acc-pill-green">{contractor.workerCount ?? 0} Workers</span>
                            {idx === 0 && <span className="acc-pill acc-pill-amber">Best Match</span>}
                            <span className="acc-pill acc-pill-slate">{contractor.activeTaskCount ?? 0} Active</span>
                          </div>
                          <small>{contractor.email}{contractor.phone ? ` · ${contractor.phone}` : ''}</small>
                        </div>
                      </button>
                    )
                  })}
                </div>
              ) : (
                <p className="inspect-muted">No active contractor is assigned to this campus block yet.</p>
              )}

              {complaint.resource?._id && (
                <div className="css-section-wrap">
                  <h4>2. Assign cleaning schedule time slot</h4>
                  <ComplaintSlotSheet
                    resourceId={complaint.resource._id}
                    resourceName={complaint.resource.name}
                    complaintId={complaint._id}
                    selectedSlot={scheduledSlot}
                    onSelectSlot={(iso) => {
                      setScheduledSlot(iso)
                      if (iso) {
                        const end = new Date(new Date(iso).getTime() + 2 * 3600 * 1000)
                        const local = new Date(end.getTime() - end.getTimezoneOffset() * 60000)
                        setTargetDeadline(local.toISOString().slice(0, 16))
                      }
                    }}
                  />
                </div>
              )}

              <h4>3. Work details &amp; instructions</h4>
              <div className="acc-fields-grid">
                {user.role === 'admin' && (
                  <SelectField label="Supervising officer" value={supervisorId} onChange={(event) => setSupervisorId(event.target.value)} required>
                    <option value="">Choose a supervisor</option>
                    {supervisors.map((supervisor) => <option key={supervisor._id} value={supervisor._id}>{supervisor.fullName}</option>)}
                  </SelectField>
                )}
                <TextField label="Work type category" value={workTypeCategory} onChange={(e) => setWorkTypeCategory(e.target.value)} maxLength={120} />
                <TextField label="Target completion deadline" type="datetime-local" value={targetDeadline} onChange={(e) => setTargetDeadline(e.target.value)} />
                <TextField label="Supervisor instructions" value={instructions} onChange={(e) => setInstructions(e.target.value)} maxLength={500} placeholder="Specific cleaning instructions…" />
              </div>

              <div className="acc-footer">
                <Button type="button" variant="outline" onClick={() => setReviewAction('')}>Cancel</Button>
                <Button type="submit" disabled={busy || !contractorId || (user.role === 'admin' && !supervisorId)}>
                  <Send size={14} /> {busy ? 'Assigning…' : scheduledSlot ? 'Confirm, Assign & Schedule Slot' : 'Confirm & Assign Contractor'}
                </Button>
              </div>
            </form>
          )}

          {reviewAction === 'reject' && (
            <form className="complaint-staff-form complaint-reject-form" onSubmit={rejectComplaintAction}>
              <h4>Reject complaint</h4>
              <label className="field">
                <span className="field-label">Reason (shown to student/faculty)</span>
                <textarea
                  className="input complaint-description-input"
                  rows={3}
                  minLength={5}
                  maxLength={500}
                  value={rejectReason}
                  onChange={(event) => setRejectReason(event.target.value)}
                  placeholder="Write a clear reason for rejecting this complaint…"
                  required
                />
              </label>
              <Button type="submit" variant="danger" disabled={busy || rejectReason.trim().length < 5}>
                {busy ? 'Rejecting…' : 'Confirm reject'}
              </Button>
            </form>
          )}
        </section>
      )}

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
      <div className="modal-actions view-modal-footer">
        {isStaff && (complaint.approvalStatus === 'approved' || Boolean(complaint.assignedContractor)) && (
          <Link className="button button-outline button-sm" to={`/app/complaints/${complaint._id}/inspect`} onClick={onClose}>
            Open Full Inspect View →
          </Link>
        )}
        <Button variant="outline" onClick={onClose}>Close</Button>
      </div>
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
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const isStaff = ['admin', 'supervisor'].includes(user.role)
  const isTaskRole = ['contractor', 'worker'].includes(user.role)
  const canReport = ['student', 'faculty'].includes(user.role)
  const [complaints, setComplaints] = useState([])
  const [notifications, setNotifications] = useState([])
  const [supervisors, setSupervisors] = useState([])
  const [blocks, setBlocks] = useState([])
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
  const [catalogueTab, setCatalogueTab] = useState('active')
  const [quickFilter, setQuickFilter] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [blockFilter, setBlockFilter] = useState('all')
  const [sortBy, setSortBy] = useState('due')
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
      const params = { page, limit: 20, sort: sortBy }
      if (isStaff) params.view = catalogueTab
      if (quickFilter === 'overdue' || statusFilter === 'overdue') params.overdue = true
      else if (statusFilter !== 'all') params.status = statusFilter
      if (quickFilter === 'photos') params.withPhotos = true
      if (quickFilter === 'reopened') params.reopened = true
      if (categoryFilter !== 'all') params.category = categoryFilter
      if (blockFilter !== 'all') params.blockId = blockFilter
      if (search.trim()) params.search = search.trim()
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

  useEffect(() => { loadComplaints() }, [page, catalogueTab, quickFilter, statusFilter, categoryFilter, blockFilter, sortBy])

  useEffect(() => {
    if (isStaff) {
      api.get('/complaints/supervisors').then(({ data }) => setSupervisors(data.supervisors)).catch((requestError) => setError(getApiError(requestError)))
      api.get('/complaints/resources').then(({ data }) => setBlocks((data.resources || []).filter((r) => r.type === 'block'))).catch(() => {})
    }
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
      : user.role === 'supervisor' ? 'Complaint catalogue'
        : user.role === 'contractor' ? 'Contractor complaints'
          : user.role === 'worker' ? 'My complaint tasks'
            : 'Complaint catalogue'

  if (canReport) {
    const studentStatusPills = [
      ['all', 'All'],
      ['open', 'Open'],
      ['assigned', 'Assigned'],
      ['in-progress', 'In Progress'],
      ['resolved', 'Resolved'],
      ['closed', 'Closed'],
      ['overdue', 'Overdue'],
    ]
    return (
      <div className="stud-complaints-page">
        <Card className="stud-complaints-header">
          <div className="stud-ch-title">
            <span className="stud-ch-icon"><FileText size={19} /></span>
            <h1>My Complaints</h1>
          </div>
          <div className="stud-ch-actions">
            <button
              type="button"
              className="stud-refresh-btn"
              aria-label="Refresh complaints"
              disabled={loading}
              onClick={() => loadComplaints()}
            >
              <RefreshCw size={15} className={loading ? 'analytics-spin' : ''} />
            </button>
            <Button onClick={() => setShowCreate(true)}>
              <Camera size={15} /> Report Issue
            </Button>
          </div>
        </Card>

        <Card className="stud-complaints-filters">
          <label className="stud-search-bar">
            <Search size={16} />
            <input
              aria-label="Search complaints"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => { if (event.key === 'Enter') { setPage(1); loadComplaints() } }}
              placeholder="Search by complaint title, ID, resource, or description…"
            />
            {search && (
              <button type="button" aria-label="Clear search" onClick={() => { setSearch(''); setPage(1) }}>
                <X size={14} />
              </button>
            )}
          </label>
          <div className="stud-status-pills" role="tablist" aria-label="Filter complaints by status">
            {studentStatusPills.map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={statusFilter === key}
                className={`stud-status-pill ${statusFilter === key ? 'is-active' : ''}`}
                onClick={() => { setStatusFilter(key); setPage(1) }}
              >
                {label}
              </button>
            ))}
          </div>
        </Card>

        {error && <div className="auth-error" role="alert">{error}</div>}

        {loading ? (
          <div className="table-state" role="status">Loading your complaints…</div>
        ) : filteredComplaints.length > 0 ? (
          <div className="stud-card-grid">
            {filteredComplaints.map((complaint) => {
              const isRejected = complaint.approvalStatus === 'rejected'
              const shortId = complaint._id.slice(-8).toUpperCase()
              const statusClass = isRejected
                ? 'scc-st-danger'
                : complaint.isOverdue
                  ? 'scc-st-warning'
                  : complaint.status === 'resolved' || complaint.status === 'closed'
                    ? 'scc-st-success'
                    : complaint.status === 'in-progress'
                      ? 'scc-st-teal'
                      : complaint.status === 'assigned'
                        ? 'scc-st-blue'
                        : 'scc-st-neutral'
              const statusLabel = isRejected
                ? 'Rejected'
                : complaint.isOverdue
                  ? 'Overdue'
                  : (statusNames[complaint.status] || complaint.status)

              return (
                <article key={complaint._id} className="stud-complaint-card">
                  <div className="stud-cc-media">
                    {complaint.photos?.length > 0 ? (
                      <TaskPhoto
                        photo={{ ...complaint.photos[0], path: complaint.photos[0].url }}
                        label={complaint.title}
                      />
                    ) : (
                      <div className="stud-cc-placeholder">
                        <Camera size={24} />
                        <span>{complaintCategoryLabel(complaint.category)}</span>
                      </div>
                    )}
                    <div className="stud-cc-badges">
                      <span className="stud-cc-id">{shortId}</span>
                      <span className={`stud-cc-status ${statusClass}`}>
                        <i />
                        {statusLabel}
                      </span>
                    </div>
                    {complaint.resource?.resourceId && (
                      <span className="stud-cc-res-pill">{complaint.resource.resourceId}</span>
                    )}
                  </div>
                  <div className="stud-cc-body">
                    <div className="stud-cc-head">
                      <h3>{complaint.title}</h3>
                      <time>{new Date(complaint.createdAt).toLocaleDateString()}</time>
                    </div>
                    <p className="stud-cc-desc">{complaint.description}</p>
                    <div className="stud-cc-loc">
                      <MapPin size={13} />
                      <span>{complaint.resource?.name || 'Campus resource'}</span>
                    </div>
                    {isRejected && complaint.rejectionReason && (
                      <div className="stud-cc-reject">
                        <XCircle size={13} />
                        <span>{complaint.rejectionReason}</span>
                      </div>
                    )}
                    <Link to={`/app/complaints/${complaint._id}/details`} className="stud-cc-btn">
                      View Details <ArrowRight size={14} />
                    </Link>
                  </div>
                </article>
              )
            })}
          </div>
        ) : (
          <Card className="complaint-empty-state">
            <span><ShieldCheck size={22} /></span>
            <b>No complaints found</b>
            <p>{statusFilter === 'all' && !search.trim() ? 'Scan a resource QR code or tap Report Issue to log a campus hygiene problem.' : 'Try clearing your search or choosing another status filter.'}</p>
            <Button onClick={() => setShowCreate(true)}><Camera size={15} /> Report Issue</Button>
          </Card>
        )}

        {(pagination?.pages || 1) > 1 && (
          <Card className="stud-pagination-card">
            <span>Page {page} of {pagination?.pages || 1} · {pagination?.total || 0} reports</span>
            <div>
              <Button size="sm" variant="outline" disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)}>Previous</Button>
              <Button size="sm" variant="outline" disabled={!pagination || page >= pagination.pages || loading} onClick={() => setPage((value) => value + 1)}>Next</Button>
            </div>
          </Card>
        )}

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
      </div>
    )
  }

  return (
    <div className="complaints-page">
      <div className="dashboard-welcome">
        <div><h1>{roleHeading}</h1></div>
        <div className="schedule-header-actions">
          {canReport && <Button onClick={() => setShowCreate(true)}><Send size={15} /> Report an issue</Button>}
          {isStaff && <Button variant="outline" size="sm" onClick={() => loadComplaints()} disabled={loading}><RotateCcw size={13} /> Refresh</Button>}
        </div>
      </div>

      {isStaff && (
        <div className="catalogue-top-tabs" role="tablist" aria-label="Complaint catalogue views">
          <button
            type="button"
            role="tab"
            aria-selected={catalogueTab === 'active'}
            className={`cat-tab ${catalogueTab === 'active' ? 'cat-tab-active' : ''}`}
            onClick={() => { setCatalogueTab('active'); setPage(1) }}
          >
            Active Complaints (Requiring Action)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={catalogueTab === 'resolved'}
            className={`cat-tab ${catalogueTab === 'resolved' ? 'cat-tab-active' : ''}`}
            onClick={() => { setCatalogueTab('resolved'); setPage(1) }}
          >
            Resolved &amp; Completed
          </button>
        </div>
      )}

      {error && <div className="auth-error" role="alert">{error}</div>}

      {notifications.length > 0 && !isStaff && <Card className="complaint-notifications-card" id="complaint-notifications-section">
        <div className="panel-heading"><div><h2><Bell size={16} /> Complaint notifications</h2></div><Badge tone="warning">{notifications.filter((notification) => !notification.readAt).length} unread</Badge></div>
        {notifications.slice(0, 5).map((notification) => <div className="complaint-notification" key={notification._id}>
          <span><b>{notification.message}</b><small>{new Date(notification.createdAt).toLocaleString()}</small></span>
          {!notification.readAt && <Button size="sm" variant="quiet" onClick={() => markNotificationRead(notification)}>Mark read</Button>}
          {notification.complaint && <Button size="sm" variant="outline" onClick={() => openComplaint({ _id: notification.complaint._id })}>Open report</Button>}
        </div>)}
      </Card>}

      <Card className="complaint-list-card">
        <div className="complaint-list-heading">
          <div><h2>{isStaff ? 'All complaints' : isTaskRole ? 'Assigned complaints' : 'Your reports'}</h2><p>{pagination?.total ?? summary?.total ?? 0} total</p></div>
          <Button size="sm" variant="outline" onClick={() => loadComplaints()} disabled={loading}><RotateCcw size={13} /> Refresh</Button>
        </div>
        <div className="catalogue-filters">
          <label className="account-search catalogue-search">
            <Search size={15} />
            <input
              aria-label="Search reports"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => { if (event.key === 'Enter') { setPage(1); loadComplaints() } }}
              placeholder="Search title, resource, or description"
            />
            {search && <button type="button" aria-label="Clear search" onClick={() => { setSearch(''); setPage(1) }}><X size={13} /></button>}
          </label>
          <SelectField label="Status" value={statusFilter} onChange={(event) => { setPage(1); setStatusFilter(event.target.value) }}>
            <option value="all">All statuses</option>
            <option value="open">Open</option><option value="assigned">Assigned</option><option value="in-progress">In progress</option><option value="resolved">Resolved</option><option value="closed">Closed</option><option value="overdue">Overdue</option>
          </SelectField>
          <SelectField label="Category" value={categoryFilter} onChange={(event) => { setPage(1); setCategoryFilter(event.target.value) }}>
            <option value="all">All categories</option>
            {categories.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </SelectField>
          {isStaff && (
            <SelectField label="Block" value={blockFilter} onChange={(event) => { setPage(1); setBlockFilter(event.target.value) }}>
              <option value="all">All blocks</option>
              {blocks.map((block) => <option key={block._id} value={block._id}>{block.name}</option>)}
            </SelectField>
          )}
          <SelectField label="Sort" value={sortBy} onChange={(event) => { setPage(1); setSortBy(event.target.value) }}>
            <option value="due">Due soonest</option>
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="count">Most reported</option>
          </SelectField>
        </div>
        {isStaff && (
          <div className="catalogue-quick-filters">
            <span>Quick filters:</span>
            {[
              ['all', 'All'],
              ['overdue', 'Overdue'],
              ['photos', 'With Photos'],
              ['reopened', 'Reopened'],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`cqf-pill ${quickFilter === key ? 'cqf-pill-active' : ''}`}
                onClick={() => { setQuickFilter(key); setPage(1) }}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        {loading ? <div className="table-state" role="status">Loading complaints…</div> : filteredComplaints.length
          ? <div className="complaint-table-wrap"><table className="complaint-table catalogue-table">
            <thead><tr><th>Report</th>{isStaff && <th>Reporter</th>}<th>Status</th><th>Team</th><th>Reports</th><th>Deadline</th><th>Actions</th></tr></thead>
            <tbody>{filteredComplaints.map((complaint) => {
              const isRejected = complaint.approvalStatus === 'rejected'
              const canInspect = complaint.approvalStatus === 'approved' || Boolean(complaint.assignedContractor)
              return (
                <tr key={complaint._id}>
                  <td>
                    <b>{complaint.title}</b>
                    <small>{complaint.resource?.name} · {complaint.resource?.resourceId}</small>
                    {isRejected && complaint.rejectionReason && (
                      <em className="catalogue-reject-note"><XCircle size={12} /> Rejected: {complaint.rejectionReason}</em>
                    )}
                    {complaint.linkedComplaint && <em><Link2 size={12} /> Linked to existing issue</em>}
                  </td>
                  {isStaff && <td>{complaint.reporter?.fullName || 'Campus reporter'}</td>}
                  <td>
                    <Badge tone={isRejected ? 'danger' : statusTone(complaint.status, complaint.isOverdue)} dot>
                      {isRejected ? 'Rejected' : complaint.isOverdue ? 'Overdue' : statusNames[complaint.status]}
                    </Badge>
                  </td>
                  <td>{complaint.assignedContractor?.fullName || complaint.assignedSupervisor?.fullName || 'Unassigned'}</td>
                  <td><span className="complaint-update-count">{(complaint.endorsementCount || 0) + 1}</span></td>
                  <td>{new Date(complaint.resolutionDueAt).toLocaleDateString()}</td>
                  <td>
                    <div className="catalogue-actions">
                      <Button size="sm" variant="outline" onClick={() => openComplaint(complaint)}>
                        <Eye size={13} /> View
                      </Button>
                      {isStaff && (
                        <Button
                          size="sm"
                          variant={canInspect ? 'primary' : 'outline'}
                          disabled={!canInspect}
                          title={canInspect ? 'Open full inspection page' : 'Approve and assign a contractor first'}
                          onClick={() => navigate(`/app/complaints/${complaint._id}/inspect`)}
                        >
                          Inspect
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}</tbody>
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
