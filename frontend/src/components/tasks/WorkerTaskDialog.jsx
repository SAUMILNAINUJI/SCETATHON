import { lazy, Suspense, useEffect, useState } from 'react'
import { Camera, Check, Clock3, MapPin, ShieldCheck, X } from 'lucide-react'
import { toast } from 'sonner'
import Button from '../ui/Button.jsx'
import Modal from '../ui/Modal.jsx'
import TextField from '../ui/TextField.jsx'
import VoiceInput from '../ui/VoiceInput.jsx'
import TaskPhoto from './TaskPhoto.jsx'
import { api, getApiError } from '../../lib/api.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { enqueueOfflineAction } from '../../lib/offlineDb.js'

const ResourceQrScanner = lazy(() => import('./ResourceQrScanner.jsx'))

const checklistItems = [
  ['floorsCleaned', 'Floors swept and cleaned'],
  ['surfacesSanitized', 'High-touch surfaces sanitized'],
  ['wasteDisposed', 'Waste collected and disposed'],
  ['suppliesChecked', 'Supplies and fixtures checked'],
]

function emptyChecklist() {
  return Object.fromEntries(checklistItems.map(([key]) => [key, false]))
}

function EvidencePhotos({ photos, title }) {
  if (!photos?.length) return <p className="task-evidence-empty">No {title.toLowerCase()} photos submitted.</p>
  return <div className="task-photo-grid">{photos.map((photo) => <TaskPhoto key={photo.filename} photo={{ ...photo, path: photo.path || photo.url }} label={title} />)}</div>
}

function SelectedPhotoThumbnails({ files, onRemove, label }) {
  const [urls, setUrls] = useState([])

  useEffect(() => {
    const nextUrls = files.map((file) => URL.createObjectURL(file))
    setUrls(nextUrls)
    return () => {
      nextUrls.forEach((url) => URL.revokeObjectURL(url))
    }
  }, [files])

  if (!urls.length) return null
  return (
    <div className="worker-thumb-grid">
      {urls.map((url, index) => (
        <div className="worker-thumb-item" key={`${files[index]?.name || label}-${index}`}>
          <img src={url} alt={label} />
          <button
            type="button"
            className="worker-thumb-remove"
            onClick={() => onRemove(index)}
            aria-label="Remove photo"
          >
            <X size={12} />
          </button>
        </div>
      ))}
    </div>
  )
}

export default function WorkerTaskDialog({ open, onClose, task, onSaved }) {
  const { user } = useAuth()
  const [showScanner, setShowScanner] = useState(false)
  const [manualValue, setManualValue] = useState('')
  const [verifiedQrValue, setVerifiedQrValue] = useState('')
  const [verified, setVerified] = useState(false)
  const [started, setStarted] = useState(false)
  const [checklist, setChecklist] = useState(emptyChecklist)
  const [beforePhotos, setBeforePhotos] = useState([])
  const [afterPhotos, setAfterPhotos] = useState([])
  const [remarks, setRemarks] = useState('')
  const [hygieneScore, setHygieneScore] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    setShowScanner(false)
    setManualValue('')
    setVerified(Boolean(task?.resourceVerifiedAt))
    setStarted(task?.status === 'in-progress')
    setChecklist(emptyChecklist())
    setBeforePhotos([])
    setAfterPhotos([])
    setRemarks('')
    setHygieneScore('')
    setError('')
  }, [open, task])

  if (!task) return null

  const canScan = ['scheduled', 'pending', 're-clean-required'].includes(task.status)
  const isInProgress = task.status === 'in-progress' || started
  const submission = task.latestSubmission

  function matchesTaskQr(value) {
    if (!value || !task?.resource?.resourceId) return false
    const trimmed = String(value).trim()
    const target = task.resource.resourceId.toUpperCase()
    if (trimmed.toUpperCase() === target || trimmed.toUpperCase() === `ISWACHH:${target}`) return true
    try {
      const parsed = new URL(trimmed)
      return parsed.pathname.toUpperCase().endsWith(`/R/${target}`)
    } catch {
      return trimmed.toUpperCase().includes(`/R/${target}`)
    }
  }

  async function verifyQr(value) {
    setShowScanner(false)
    setBusy(true)
    setError('')
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      if (!matchesTaskQr(value)) {
        setError('The scanned QR code does not match the resource assigned to this task.')
        setBusy(false)
        return
      }
      setVerifiedQrValue(value)
      setVerified(true)
      setManualValue('')
      toast.success('QR code matched offline. Will verify on server when uploaded.')
      setBusy(false)
      return
    }
    try {
      const { data } = await api.post(`/tasks/${task.id}/verify-resource`, { qrValue: value })
      setVerifiedQrValue(value)
      setVerified(true)
      setManualValue('')
      setShowScanner(false)
      toast.success(data.message)
      onSaved()
    } catch (requestError) {
      setError(getApiError(requestError))
    } finally {
      setBusy(false)
    }
  }

  async function startCleaning() {
    setBusy(true)
    setError('')
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setVerified(true)
      setStarted(true)
      toast.success('Started offline. Complete checklist and photo, then submit.')
      setBusy(false)
      return
    }
    try {
      await api.post(`/tasks/${task.id}/start`)
      setVerified(true)
      setStarted(true)
      toast.success('Cleaning started. Complete the checklist and add photo evidence when finished.')
      onSaved()
    } catch (requestError) {
      setError(getApiError(requestError))
    } finally {
      setBusy(false)
    }
  }

  async function submitEvidence(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      try {
        const queuedPhotos = [
          ...beforePhotos.map((file) => ({ stage: 'before', name: file.name, type: file.type, blob: file })),
          ...afterPhotos.map((file) => ({ stage: 'after', name: file.name, type: file.type, blob: file })),
        ]
        await enqueueOfflineAction({
          userId: user?.id,
          type: 'task-submit',
          payload: {
            taskId: task.id,
            qrValue: verifiedQrValue || `ISWACHH:${task.resource?.resourceId}`,
            checklist,
            remarks,
            hygieneScore,
          },
          photos: queuedPhotos,
        })
        window.dispatchEvent(new Event('iswachh-queue-updated'))
        toast.success('Saved on phone, waiting to upload.')
        onClose()
      } catch {
        setError('Could not save this submission offline. Please try again.')
      } finally {
        setBusy(false)
      }
      return
    }
    try {
      const formData = new FormData()
      formData.append('checklist', JSON.stringify(checklist))
      formData.append('remarks', remarks)
      formData.append('hygieneScore', hygieneScore)
      formData.append('actionAt', new Date().toISOString())
      beforePhotos.forEach((photo) => formData.append('beforePhotos', photo))
      afterPhotos.forEach((photo) => formData.append('afterPhotos', photo))
      await api.post(`/tasks/${task.id}/submit`, formData, { headers: { 'Content-Type': 'multipart/form-data' } })
      toast.success('Cleaning evidence submitted for supervisor verification.')
      onSaved()
      onClose()
    } catch (requestError) {
      setError(getApiError(requestError))
    } finally {
      setBusy(false)
    }
  }

  function choosePhotos(event, setPhotos, currentPhotos) {
    const incoming = Array.from(event.target.files || [])
    event.target.value = ''
    if (!incoming.length) return
    if (incoming.some((file) => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 4 * 1024 * 1024)) {
      setError('Choose JPEG, PNG, or WebP photos no larger than 4 MB each.')
      return
    }
    const merged = [...currentPhotos, ...incoming].slice(0, 2)
    if (currentPhotos.length + incoming.length > 2) {
      setError('Choose no more than two photos for each cleaning stage.')
    } else {
      setError('')
    }
    setPhotos(merged)
  }

  const allChecklistDone = checklistItems.every(([key]) => checklist[key])

  return (
    <Modal open={open} onClose={onClose} title="Cleaning task details" className="admin-modal worker-task-modal">
      <div className="task-action-summary">
        {task.complaint && <b className="complaint-task-tag">Complaint</b>}
        <b>{task.title}</b>
        <span><MapPin size={12} /> {task.resource?.name} · {task.resource?.resourceId}</span>
        <span><Clock3 size={12} /> Scheduled {new Date(task.scheduledAt).toLocaleString()}</span>
      </div>
      {task.complaint && <section className="task-work-step complaint-task-context">
        <div className="task-step-heading"><span>!</span><div><b>Student report</b><small>{task.complaint.description}</small></div></div>
        <EvidencePhotos photos={task.complaint.photos} title="Before (student report)" />
      </section>}

      {task.status === 'pending-verification' && submission && <section className="task-submission-state">
        <BadgeLine icon={<ShieldCheck size={15} />} title="Submitted for supervisor verification" detail={`Submitted ${new Date(submission.submittedAt).toLocaleString()}`} />
        <EvidencePhotos photos={task.complaint ? task.complaint.photos : submission.beforePhotos} title={task.complaint ? 'Before (student report)' : 'Before cleaning'} />
        <EvidencePhotos photos={submission.afterPhotos} title="After cleaning" />
      </section>}

      {task.status === 're-clean-required' && <p className="task-reclean-reason"><b>{submission?.status === 'rejected' ? 'Supervisor rejection:' : 'Re-clean requested:'}</b> {submission?.rejectionReason || submission?.reCleanReason || 'Please review the latest review feedback.'}</p>}

      {canScan && <>
        <section className="task-work-step">
          <div className="task-step-heading"><span>1</span><div><b>Verify this resource</b><small>Scan the QR code attached to the assigned campus space.</small></div></div>
          {verified
            ? <div className="task-verified-banner"><ShieldCheck size={16} /> Verified: {task.resource?.resourceId}</div>
            : <>
              {!showScanner ? <Button type="button" variant="outline" onClick={() => setShowScanner(true)}><Camera size={15} /> Scan resource QR code</Button> : <Suspense fallback={<div className="table-state" role="status">Loading camera scanner…</div>}><ResourceQrScanner onScan={verifyQr} onClose={() => setShowScanner(false)} /></Suspense>}
              <form className="task-manual-qr" onSubmit={(event) => { event.preventDefault(); verifyQr(manualValue.trim()) }}>
                <TextField label="Or enter the printed code" value={manualValue} onChange={(event) => setManualValue(event.target.value)} placeholder="ISWACHH:SCET-…" maxLength={120} />
                <Button type="submit" variant="outline" disabled={busy || !manualValue.trim()}>Verify code</Button>
              </form>
            </>}
        </section>
        {verified && <div className="task-start-action"><Button type="button" onClick={startCleaning} disabled={busy}><Check size={14} /> {busy ? 'Starting…' : 'Start cleaning'}</Button></div>}
      </>}

      {isInProgress && <form className="worker-cleaning-form" onSubmit={submitEvidence}>
        <div className="task-work-step">
          <div className="task-step-heading"><span>2</span><div><b>Cleaning checklist</b><small>Confirm each step before submitting the task.</small></div></div>
          <div className="task-checklist">
            {checklistItems.map(([key, label]) => <label key={key}>
              <input type="checkbox" checked={checklist[key]} onChange={(event) => setChecklist((current) => ({ ...current, [key]: event.target.checked }))} />
              <span>{label}</span>
            </label>)}
          </div>
        </div>
        <div className="task-work-step">
          <div className="task-step-heading"><span>3</span><div><b>Take cleaning photo</b><small>Use your camera to take one or two photos per stage (4 MB each).</small></div></div>
          <div className="task-photo-upload-grid">
            {!task.complaint && (
              <div className="worker-photo-stage">
                <label className="task-photo-upload worker-camera-btn">
                  <Camera size={20} />
                  <b>Before photo</b>
                  <span>{beforePhotos.length ? 'Add another photo' : 'Open camera'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    capture="environment"
                    onChange={(event) => choosePhotos(event, setBeforePhotos, beforePhotos)}
                  />
                </label>
                <SelectedPhotoThumbnails
                  files={beforePhotos}
                  label="Before photo preview"
                  onRemove={(index) => setBeforePhotos((items) => items.filter((_, i) => i !== index))}
                />
              </div>
            )}
            <div className="worker-photo-stage">
              <label className="task-photo-upload worker-camera-btn">
                <Camera size={20} />
                <b>After photo</b>
                <span>{afterPhotos.length ? 'Add another photo' : 'Open camera'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="environment"
                  onChange={(event) => choosePhotos(event, setAfterPhotos, afterPhotos)}
                />
              </label>
              <SelectedPhotoThumbnails
                files={afterPhotos}
                label="After photo preview"
                onRemove={(index) => setAfterPhotos((items) => items.filter((_, i) => i !== index))}
              />
            </div>
          </div>
        </div>
        <TextField label="Hygiene score (0–100)" type="number" min="0" max="100" step="1" value={hygieneScore} onChange={(event) => setHygieneScore(event.target.value)} placeholder="Optional" />
        <label className="field"><span className="field-label">Remarks <span className="field-optional">Optional</span></span><textarea className="input resource-notes-input" value={remarks} onChange={(event) => setRemarks(event.target.value)} maxLength={500} placeholder="Add supplies, maintenance, or cleaning notes" /></label>
        <VoiceInput
          disabled={busy}
          onInsert={(spoken) => setRemarks((current) => {
            const next = current.trim() ? `${current.trim()} ${spoken}` : spoken
            return next.slice(0, 500)
          })}
        />
        <div className="task-submit-caption"><ShieldCheck size={14} /> Your evidence will be saved locally and sent to your supervisor for verification.</div>
        {error && <div className="auth-error" role="alert">{error}</div>}
        <div className="modal-actions"><Button type="button" variant="outline" onClick={onClose} disabled={busy}>Close</Button><Button type="submit" disabled={busy || !allChecklistDone || (!task.complaint && !beforePhotos.length) || !afterPhotos.length}>{busy ? 'Submitting…' : 'Submit for verification'}</Button></div>
      </form>}

      {error && !isInProgress && <div className="auth-error task-work-error" role="alert">{error}</div>}
      {task.status !== 'pending-verification' && !canScan && !isInProgress && <div className="task-verification-note"><ShieldCheck size={15} /> This task is {task.status.replaceAll('-', ' ')}.</div>}
    </Modal>
  )
}

function BadgeLine({ icon, title, detail }) {
  return <div className="task-submission-status">{icon}<span><b>{title}</b><small>{detail}</small></span></div>
}
