import mongoose from 'mongoose'

export const COMPLAINT_CATEGORIES = [
  'dirty-floor',
  'dirty-washroom',
  'water-leakage',
  'overflowing-dustbin',
  'bad-smell',
  'unclean-classroom',
  'broken-sanitation-facilities',
  'other-hygiene-issues',
]

export const COMPLAINT_STATUSES = ['open', 'assigned', 'in-progress', 'resolved', 'closed']

const updateSchema = new mongoose.Schema(
  {
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    kind: {
      type: String,
      enum: ['submitted', 'assigned', 'status', 'progress', 'linked', 'resolution-confirmed', 'reopened', 'rejected', 'escalated'],
      required: true,
    },
    message: { type: String, required: true, trim: true, maxlength: 500 },
    status: { type: String, enum: COMPLAINT_STATUSES, required: true },
  },
  { timestamps: true },
)

const escalationSchema = new mongoose.Schema(
  {
    level: { type: String, enum: ['supervisor', 'admin'], required: true },
    reason: { type: String, required: true, trim: true, maxlength: 500 },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    escalatedAt: { type: Date, required: true, default: Date.now },
  },
  { _id: false },
)

const photoSchema = new mongoose.Schema(
  {
    filename: { type: String, required: true },
    mimeType: { type: String, enum: ['image/jpeg', 'image/png', 'image/webp'], required: true },
    size: { type: Number, required: true, min: 1 },
  },
  { _id: false },
)

const complaintSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    category: { type: String, enum: COMPLAINT_CATEGORIES, required: true },
    description: { type: String, required: true, trim: true, maxlength: 2000 },
    reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    resource: { type: mongoose.Schema.Types.ObjectId, ref: 'CampusResource', required: true, index: true },
    status: { type: String, enum: COMPLAINT_STATUSES, required: true, default: 'open', index: true },
    assignedSupervisor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    assignedContractor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    responsibleTeam: { type: String, trim: true, maxlength: 100 },
    linkedComplaint: { type: mongoose.Schema.Types.ObjectId, ref: 'Complaint', default: null },
    endorsedBy: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], default: [], select: false },
    endorsementCount: { type: Number, min: 0, default: 0 },
    photos: { type: [photoSchema], default: [] },
    updates: { type: [updateSchema], default: [] },
    resolutionDueAt: { type: Date, required: true, index: true },
    resolvedAt: { type: Date },
    closedAt: { type: Date },
    supervisorEscalatedAt: { type: Date },
    escalatedAt: { type: Date },
    qualityEscalatedAt: { type: Date },
    rejectionCount: { type: Number, min: 0, default: 0 },
    reopenCount: { type: Number, min: 0, default: 0 },
    approvalStatus: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
    rejectionReason: { type: String, trim: true, maxlength: 500, default: '' },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date },
    workTypeCategory: { type: String, trim: true, maxlength: 120, default: '' },
    officerInstructions: { type: String, trim: true, maxlength: 500, default: '' },
    targetDeadline: { type: Date },
    previousAssignments: {
      type: [new mongoose.Schema({
        contractor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        contractorName: { type: String, trim: true },
        assignedAt: { type: Date },
        archivedAt: { type: Date, default: Date.now },
      }, { _id: false })],
      default: [],
    },
    escalationHistory: { type: [escalationSchema], default: [] },
    cleanlinessRating: { type: Number, min: 1, max: 5 },
    ratingComment: { type: String, trim: true, maxlength: 500 },
    clientRequestId: { type: String, trim: true, maxlength: 120, unique: true, sparse: true },
    actionAt: { type: Date },
    uploadedAt: { type: Date },
    seedKey: { type: String, unique: true, sparse: true, select: false },
  },
  { timestamps: true },
)

complaintSchema.index({ status: 1, createdAt: -1 })
complaintSchema.index({ resource: 1, category: 1, status: 1, createdAt: -1 })
complaintSchema.index({ assignedSupervisor: 1, status: 1, resolutionDueAt: 1 })
complaintSchema.index({ assignedContractor: 1, status: 1 })
complaintSchema.virtual('linkedTask', {
  ref: 'CleaningTask',
  localField: '_id',
  foreignField: 'complaint',
  justOne: true,
})

export default mongoose.model('Complaint', complaintSchema)
