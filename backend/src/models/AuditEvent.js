import mongoose from 'mongoose'

const auditEventSchema = new mongoose.Schema(
  {
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', immutable: true },
    actorRole: { type: String, enum: ['admin', 'supervisor', 'contractor', 'worker', 'student', 'faculty', 'system'], required: true, immutable: true },
    action: {
      type: String,
      enum: [
        'task-created',
        'task-contractor-assigned',
        'task-worker-assigned',
        'task-qr-scanned',
        'task-started',
        'task-photos-uploaded',
        'task-submitted',
        'task-approved',
        'task-rejected',
        'task-reclean-requested',
        'complaint-submitted',
        'complaint-assigned',
        'complaint-progress',
        'complaint-work-rejected',
        'complaint-linked',
        'complaint-resolved',
        'complaint-closed',
        'complaint-reopened',
        'complaint-escalated',
      ],
      required: true,
      immutable: true,
    },
    resource: { type: mongoose.Schema.Types.ObjectId, ref: 'CampusResource', immutable: true },
    task: { type: mongoose.Schema.Types.ObjectId, ref: 'CleaningTask', immutable: true },
    submission: { type: mongoose.Schema.Types.ObjectId, ref: 'TaskSubmission', immutable: true },
    complaint: { type: mongoose.Schema.Types.ObjectId, ref: 'Complaint', immutable: true },
    details: {
      type: new mongoose.Schema({
        message: { type: String, trim: true, maxlength: 500 },
        attempt: { type: Number, min: 1 },
        beforePhotoCount: { type: Number, min: 0 },
        afterPhotoCount: { type: Number, min: 0 },
        qrResourceId: { type: String, trim: true, maxlength: 64 },
        escalationLevel: { type: String, enum: ['supervisor', 'admin'] },
      }, { _id: false, strict: 'throw' }),
      immutable: true,
    },
    seedKey: { type: String, unique: true, sparse: true, select: false, immutable: true },
    occurredAt: { type: Date, required: true, default: Date.now, immutable: true },
  },
  { versionKey: false },
)

auditEventSchema.index({ occurredAt: -1 })
auditEventSchema.index({ task: 1, occurredAt: -1 })
auditEventSchema.index({ complaint: 1, occurredAt: -1 })
auditEventSchema.index({ resource: 1, occurredAt: -1 })

export default mongoose.model('AuditEvent', auditEventSchema)
