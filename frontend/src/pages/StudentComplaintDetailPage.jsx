import { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  ClipboardList,
  Clock3,
  MapPin,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import SelectField from '../components/ui/SelectField.jsx'
import TaskPhoto from '../components/tasks/TaskPhoto.jsx'
import TextField from '../components/ui/TextField.jsx'
import { api, getApiError } from '../lib/api.js'
import { complaintCategoryLabel } from '../lib/complaintCategories.js'

const PROGRESSION_STEPS = [
  { key: 'submitted', label: 'Submitted', sub: 'Logged by you' },
  { key: 'review', label: 'Under Review', sub: 'Supervisor triage' },
  { key: 'assigned', label: 'Assigned', sub: 'Contractor set' },
  { key: 'progress', label: 'In Progress', sub: 'Cleaning active' },
  { key: 'verify', label: 'Verification', sub: 'Evidence uploaded' },
  { key: 'resolved', label: 'Resolved', sub: 'Verified complete' },
]

function getStepIndex(complaint) {
  if (complaint.status === 'resolved' || complaint.status === 'closed') return 5
  if (complaint.linkedTask?.status === 'pending-verification') return 4
  if (complaint.status === 'in-progress') return 3
  if (complaint.assignedContractor || complaint.status === 'assigned') return 2
  if (complaint.approvalStatus === 'approved') return 1
  return 0
}

function statusBadgeTone(complaint) {
  if (complaint.approvalStatus === 'rejected') return 'danger'
  if (complaint.isOverdue) return 'warning'
  if (complaint.status === 'resolved' || complaint.status === 'closed') return 'success'
  if (complaint.status === 'in-progress') return 'teal'
  return 'neutral'
}

export default function StudentComplaintDetailPage() {
  const { complaintId } = useParams()
  const [complaint, setComplaint] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [rating, setRating] = useState('5')
  const [ratingComment, setRatingComment] = useState('')
  const [reopenReason, setReopenReason] = useState('')

  const loadComplaint = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const { data } = await api.get(`/complaints/${complaintId}`)
      setComplaint(data.complaint)
    } catch (requestError) {
      setError(getApiError(requestError))
    } finally {
      setLoading(false)
    }
  }, [complaintId])

  useEffect(() => { loadComplaint() }, [loadComplaint])

  async function handleConfirm(event) {
    event.preventDefault()
    setBusy(true)
    try {
      await api.post(`/complaints/${complaintId}/confirm`, {
        cleanlinessRating: rating,
        ratingComment,
      })
      toast.success('Resolution confirmed. Thank you for your feedback!')
      await loadComplaint()
    } catch (requestError) {
      toast.error(getApiError(requestError))
    } finally {
      setBusy(false)
    }
  }

  async function handleReopen(event) {
    event.preventDefault()
    if (reopenReason.trim().length < 5) {
      toast.error('Enter a reason of at least 5 characters.')
      return
    }
    setBusy(true)
    try {
      await api.post(`/complaints/${complaintId}/reopen`, { reason: reopenReason.trim() })
      toast.success('Complaint reopened for follow-up.')
      setReopenReason('')
      await loadComplaint()
    } catch (requestError) {
      toast.error(getApiError(requestError))
    } finally {
      setBusy(false)
    }
  }

  if (loading && !complaint) {
    return <div className="table-state" role="status">Loading complaint details…</div>
  }

  if (error && !complaint) {
    return (
      <div className="stud-detail-page">
        <Link to="/app/complaints" className="button button-outline button-sm">
          <ArrowLeft size={15} /> Back to My Complaints
        </Link>
        <div className="auth-error" role="alert">{error}</div>
      </div>
    )
  }

  if (!complaint) return null

  const isRejected = complaint.approvalStatus === 'rejected'
  const stepIdx = getStepIndex(complaint)
  const verifiedAfter = complaint.linkedTask?.latestSubmission?.status === 'verified'
    ? (complaint.linkedTask.latestSubmission.afterPhotos || [])
    : []

  return (
    <div className="stud-detail-page">
      <Card className="stud-detail-topbar">
        <div className="stud-dt-left">
          <Link to="/app/complaints" className="button button-outline button-sm">
            <ArrowLeft size={15} /> Back to My Complaints
          </Link>
          <div className="stud-dt-title">
            <div className="stud-dt-pills">
              <Badge tone="neutral">{complaint._id.slice(-8).toUpperCase()}</Badge>
              {complaint.resource?.resourceId && <Badge tone="teal">{complaint.resource.resourceId}</Badge>}
            </div>
            <h1>{complaint.title}</h1>
          </div>
        </div>
        <div className="stud-dt-right">
          <Button variant="outline" size="sm" onClick={loadComplaint} disabled={loading} aria-label="Refresh">
            <RefreshCw size={14} className={loading ? 'analytics-spin' : ''} />
          </Button>
          <Badge tone={statusBadgeTone(complaint)} dot>
            {isRejected ? 'Rejected' : complaint.isOverdue ? 'Overdue' : complaint.status.replaceAll('-', ' ')}
          </Badge>
        </div>
      </Card>

      {/* Reported Photo Evidence Hero Card */}
      <Card className="stud-photo-hero-card">
        <div className="stud-section-head">
          <h2>Reported Photo Evidence</h2>
          <Badge tone={statusBadgeTone(complaint)} dot>
            {isRejected ? 'Rejected' : complaint.status.replaceAll('-', ' ')}
          </Badge>
        </div>

        {verifiedAfter.length > 0 ? (
          <div className="post-compare-grid">
            <div className="post-photo-slot">
              <span className="post-photo-tag post-tag-before">Before</span>
              <div className="post-photo-thumbs">
                {(complaint.photos || []).map((p) => (
                  <TaskPhoto key={p.filename} photo={{ ...p, path: p.url }} label="Before" />
                ))}
                {!complaint.photos?.length && <div className="post-photo-empty">No before photo</div>}
              </div>
            </div>
            <div className="post-photo-slot">
              <span className="post-photo-tag post-tag-after">After (Verified)</span>
              <div className="post-photo-thumbs">
                {verifiedAfter.map((p) => (
                  <TaskPhoto key={p.filename} photo={p} label="After" />
                ))}
              </div>
            </div>
          </div>
        ) : complaint.photos?.length > 0 ? (
          <div className="stud-hero-photo-wrap">
            <TaskPhoto
              photo={{ ...complaint.photos[0], path: complaint.photos[0].url }}
              label={complaint.title}
            />
            <div className="stud-hero-photo-overlay">
              <span>{complaintCategoryLabel(complaint.category)}</span>
              <p>{complaint.description}</p>
            </div>
          </div>
        ) : (
          <div className="stud-no-photo-banner">
            <Camera size={26} />
            <span>No photo attached with this report</span>
          </div>
        )}
      </Card>

      {/* Live Status Progression */}
      <Card className="stud-progress-card">
        <div className="stud-section-head">
          <div>
            <h2>Live Status Progression</h2>
            <small className="stud-subcopy">Step-by-step tracking from submission to verification.</small>
          </div>
          <Badge tone="neutral">6 stages</Badge>
        </div>
        <ol className="inspect-stepper-v2">
          {PROGRESSION_STEPS.map((st, idx) => (
            <li key={st.key} className={idx < stepIdx ? 'is-done' : idx === stepIdx ? 'is-active' : ''}>
              <span>{idx < stepIdx ? '✓' : idx + 1}</span>
              <div>
                <b>{st.label}</b>
                <small>{st.sub}</small>
              </div>
            </li>
          ))}
        </ol>
      </Card>

      {isRejected && complaint.rejectionReason && (
        <div className="inspect-rejection-box">
          <XCircle size={18} />
          <div>
            <b>Complaint rejected by supervisor</b>
            <p>{complaint.rejectionReason}</p>
          </div>
        </div>
      )}

      {/* Location + Issue Description */}
      <div className="inspect-grid">
        <Card className="inspect-card">
          <h2><MapPin size={16} /> Location &amp; Resource Details</h2>
          <dl className="inspect-summary-dl">
            <div><dt>Resource</dt><dd>{complaint.resource?.name || '—'}</dd></div>
            <div><dt>Resource ID</dt><dd>{complaint.resource?.resourceId || '—'}</dd></div>
            <div><dt>Category</dt><dd>{complaintCategoryLabel(complaint.category)}</dd></div>
            <div><dt>Submitted</dt><dd>{new Date(complaint.createdAt).toLocaleString()}</dd></div>
            <div><dt>Target Deadline</dt><dd>{new Date(complaint.resolutionDueAt).toLocaleString()}</dd></div>
            {complaint.assignedSupervisor && (
              <div><dt>Supervisor</dt><dd>{complaint.assignedSupervisor.fullName}</dd></div>
            )}
            {complaint.assignedContractor && (
              <div><dt>Assigned Team</dt><dd>{complaint.assignedContractor.fullName}</dd></div>
            )}
          </dl>
        </Card>

        <Card className="inspect-card">
          <h2><ClipboardList size={16} /> Issue Description</h2>
          <p className="inspect-description">{complaint.description}</p>
          <div className="stud-privacy-note">
            <ShieldCheck size={16} />
            <div>
              <b>Campus Hygiene Tracking</b>
              <span>Updates are posted here automatically as the team works on this report.</span>
            </div>
          </div>
          {complaint.endorsementCount > 0 && (
            <div className="stud-endorse-note">
              <AlertTriangle size={14} />
              <span>{complaint.endorsementCount + 1} students/faculty reported this same problem.</span>
            </div>
          )}
        </Card>
      </div>

      {/* Confirm Resolution / Rating */}
      {complaint.status === 'resolved' && !isRejected && (
        <Card className="inspect-card">
          <h2><CheckCircle2 size={16} /> Confirm Resolution &amp; Rate Cleanliness</h2>
          <form className="complaint-feedback-form" style={{ margin: 0 }} onSubmit={handleConfirm}>
            <div className="complaint-rating-fields">
              <SelectField label="Cleanliness rating (1–5)" value={rating} onChange={(e) => setRating(e.target.value)} required>
                <option value="5">5 — Excellent</option>
                <option value="4">4 — Good</option>
                <option value="3">3 — Satisfactory</option>
                <option value="2">2 — Needs attention</option>
                <option value="1">1 — Poor</option>
              </SelectField>
              <TextField label="Comment (optional)" value={ratingComment} onChange={(e) => setRatingComment(e.target.value)} placeholder="Share brief feedback…" maxLength={500} />
            </div>
            <Button type="submit" disabled={busy}>
              <CheckCircle2 size={15} /> {busy ? 'Saving…' : 'Confirm & Close'}
            </Button>
          </form>
        </Card>
      )}

      {/* Reopen */}
      {complaint.status === 'closed' && !isRejected && (
        <Card className="inspect-card">
          <h2>Still seeing the issue?</h2>
          {complaint.cleanlinessRating && (
            <p className="inspect-muted">Your rating: <b>{complaint.cleanlinessRating}/5</b>{complaint.ratingComment ? ` · ${complaint.ratingComment}` : ''}</p>
          )}
          <form className="complaint-feedback-form" style={{ margin: 0 }} onSubmit={handleReopen}>
            <textarea
              className="input complaint-description-input"
              rows={2}
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              placeholder="Describe what remains unresolved…"
              required
            />
            <Button type="submit" variant="outline" disabled={busy || reopenReason.trim().length < 5}>
              <RotateCcw size={14} /> Reopen complaint
            </Button>
          </form>
        </Card>
      )}

      {/* Action Audit Trail */}
      <Card className="inspect-card">
        <div className="stud-section-head">
          <h2><Clock3 size={16} /> Action Audit Trail</h2>
          <small className="stud-subcopy">{complaint.updates?.length || 0} event{(complaint.updates?.length || 0) === 1 ? '' : 's'}</small>
        </div>
        {complaint.updates?.length > 0 ? (
          <ol className="stud-trail-list">
            {[...complaint.updates].reverse().map((update, idx) => (
              <li key={update._id || idx}>
                <span className="stud-trail-num">{complaint.updates.length - idx}</span>
                <div>
                  <b>{update.status.replaceAll('-', ' ')}</b>
                  <p>{update.message}</p>
                  <small>Actor: {update.actor?.fullName || 'i-Swachh SCET'}</small>
                </div>
                <time>{new Date(update.createdAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</time>
              </li>
            ))}
          </ol>
        ) : (
          <p className="inspect-muted">No updates yet.</p>
        )}
      </Card>
    </div>
  )
}
