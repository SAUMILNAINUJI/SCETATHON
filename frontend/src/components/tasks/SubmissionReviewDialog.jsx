import { useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, ClipboardCheck, ImagePlus, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import Button from '../ui/Button.jsx'
import Modal from '../ui/Modal.jsx'
import VoiceInput from '../ui/VoiceInput.jsx'
import TaskPhoto from './TaskPhoto.jsx'
import { api, getApiError } from '../../lib/api.js'

const checklistLabels = {
  floorsCleaned: 'Floors swept and cleaned',
  surfacesSanitized: 'High-touch surfaces sanitized',
  wasteDisposed: 'Waste collected and disposed',
  suppliesChecked: 'Supplies and fixtures checked',
}

function PhotoGroup({ photos, title }) {
  return (
    <section className="task-evidence-group">
      <h3><ImagePlus size={14} /> {title}</h3>
      {photos?.length
        ? <div className="task-photo-grid">{photos.map((photo) => <TaskPhoto key={photo.filename} photo={{ ...photo, path: photo.path || photo.url }} label={title} />)}</div>
        : <p className="task-evidence-empty">No photos attached.</p>}
    </section>
  )
}

export default function SubmissionReviewDialog({ open, onClose, task, role, onSaved }) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [auditEvents, setAuditEvents] = useState([])
  const [auditLoading, setAuditLoading] = useState(false)
  const submission = task?.latestSubmission

  useEffect(() => {
    setReason('')
    setError('')
    setAuditEvents([])
    if (!open || !task?.id || !['admin', 'supervisor'].includes(role)) return undefined
    let active = true
    setAuditLoading(true)
    api.get('/tasks/audit', { params: { taskId: task.id } })
      .then(({ data }) => { if (active) setAuditEvents(data.events) })
      .catch((requestError) => { if (active) setError(getApiError(requestError)) })
      .finally(() => { if (active) setAuditLoading(false) })
    return () => { active = false }
  }, [open, task, role])

  if (!task) return null

  async function review(action) {
    setBusy(true)
    setError('')
    try {
      if (action === 'reclean') {
        if (role === 'contractor') {
          await api.patch(`/tasks/${task.id}/reclean`, { reason })
          toast.success('Re-cleaning requested. The worker has been notified.')
        } else {
          await api.patch(`/tasks/${task.id}/verify`, { action, reason })
          toast.success('Task returned for re-cleaning. The worker has been notified.')
        }
      } else if (action === 'reject') {
        await api.patch(`/tasks/${task.id}/verify`, { action, reason })
        toast.success('Submission rejected with a recorded reason.')
      } else {
        await api.patch(`/tasks/${task.id}/verify`, { action: 'approve' })
        toast.success('Cleaning submission approved and task completed.')
      }
      onSaved()
      onClose()
    } catch (requestError) {
      const message = getApiError(requestError)
      setError(message)
      toast.error(message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Review cleaning evidence" className="admin-modal submission-review-modal">
      <div className="task-action-summary">
        <b>{task.title}</b>
        <span>{task.resource?.name} · {task.resource?.resourceId}</span>
        <span>Worker: {submission?.worker?.fullName || task.assignedWorker?.fullName || 'Campus worker'}</span>
        {submission?.startedAt && <span>Worker started {new Date(submission.startedAt).toLocaleString()}</span>}
        {submission?.qrResourceId && <span>QR verified: {submission.qrResourceId} · {new Date(submission.resourceVerifiedAt).toLocaleString()}</span>}
        {submission?.submittedAt && <span>Submitted {new Date(submission.submittedAt).toLocaleString()} · Attempt {submission.attempt}</span>}
      </div>

      {submission ? <>
        <div className="task-review-checklist">
          <h3><ClipboardCheck size={14} /> Completed checklist</h3>
          {Object.entries(checklistLabels).map(([key, label]) => <div key={key}><CheckCircle2 size={13} /> {label}</div>)}
        </div>
        <div className="task-evidence-columns">
          <PhotoGroup photos={task.complaint ? task.complaint.photos : submission.beforePhotos} title={task.complaint ? 'Before (student report)' : 'Before cleaning'} />
          <PhotoGroup photos={submission.afterPhotos} title="After cleaning" />
        </div>
        {submission.hygieneScore != null && <p className="task-review-score">Worker hygiene score: <b>{submission.hygieneScore}/100</b></p>}
        {submission.remarks && <div className="task-review-remarks"><b>Worker remarks</b><p>{submission.remarks}</p></div>}
        {submission.reCleanReason && <div className="task-reclean-reason"><b>Re-cleaning requested:</b> {submission.reCleanReason}</div>}
        {submission.rejectionReason && <div className="task-reclean-reason"><b>Rejection reason:</b> {submission.rejectionReason}</div>}
      </> : <p className="task-evidence-empty">No cleaning submission is attached to this task.</p>}

      {['contractor', 'supervisor', 'admin'].includes(role) && task.status === 'pending-verification' && <>
        <label className="field"><span className="field-label">{role === 'contractor' ? 'Re-cleaning reason' : 'Review reason'}</span><textarea className="input resource-notes-input" value={reason} onChange={(event) => setReason(event.target.value)} minLength={5} maxLength={500} placeholder="Describe what needs to be corrected or why this submission is rejected" /></label>
        <VoiceInput
          disabled={busy}
          onInsert={(spoken) => setReason((current) => {
            const next = current.trim() ? `${current.trim()} ${spoken}` : spoken
            return next.slice(0, 500)
          })}
        />
      </>}
      {['supervisor', 'admin'].includes(role) && <section className="task-audit-trail">
        <h3><ShieldCheck size={14} /> Immutable audit trail</h3>
        {auditLoading ? <p className="task-evidence-empty">Loading audit history…</p> : auditEvents.length
          ? <ol>{auditEvents.map((event) => <li key={event._id}><b>{event.action.replaceAll('-', ' ')}</b><span>{event.actor?.fullName || 'i-Swachh system'} · {new Date(event.occurredAt).toLocaleString()}</span>{event.details?.message && <small>{event.details.message}</small>}</li>)}</ol>
          : <p className="task-evidence-empty">No audit entries are recorded for this task yet.</p>}
      </section>}
      {error && <div className="auth-error" role="alert">{error}</div>}
      <div className="modal-actions">
        <Button type="button" variant="outline" onClick={onClose} disabled={busy}>Close</Button>
        {role === 'contractor' && task.status === 'pending-verification' && <Button type="button" variant="danger" onClick={() => review('reclean')} disabled={busy || reason.trim().length < 5}><AlertTriangle size={14} /> {busy ? 'Saving…' : 'Request re-cleaning'}</Button>}
        {['supervisor', 'admin'].includes(role) && task.status === 'pending-verification' && <>
          <Button type="button" variant="danger" onClick={() => review('reject')} disabled={busy || !submission || reason.trim().length < 5}><AlertTriangle size={14} /> {busy ? 'Saving…' : 'Reject submission'}</Button>
          <Button type="button" variant="outline" onClick={() => review('reclean')} disabled={busy || !submission || reason.trim().length < 5}><ImagePlus size={14} /> Send for re-cleaning</Button>
          <Button type="button" onClick={() => review('approve')} disabled={busy || !submission}><ShieldCheck size={14} /> {busy ? 'Saving…' : 'Approve cleaning'}</Button>
        </>}
      </div>
    </Modal>
  )
}
