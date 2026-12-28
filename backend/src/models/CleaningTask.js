import mongoose from 'mongoose'

const cleaningTaskSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    resource: { type: mongoose.Schema.Types.ObjectId, ref: 'CampusResource', required: true },
    complaint: { type: mongoose.Schema.Types.ObjectId, ref: 'Complaint' },
    schedule: { type: mongoose.Schema.Types.ObjectId, ref: 'CleaningSchedule' },
    occurrenceAt: { type: Date },
    assignedContractor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    assignedWorker: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    scheduledAt: { type: Date, required: true },
    completedAt: { type: Date },
    priorityScore: { type: Number, min: 0, max: 100, default: 0 },
    priorityFactors: {
      usage: { type: Number, min: 0, max: 40, default: 0 },
      complaints: { type: Number, min: 0, max: 35, default: 0 },
      delay: { type: Number, min: 0, max: 25, default: 0 },
    },
    assignmentVersion: { type: Number, default: 0 },
    startedAt: { type: Date },
    resourceVerifiedAt: { type: Date },
    latestSubmission: { type: mongoose.Schema.Types.ObjectId, ref: 'TaskSubmission' },
    status: {
      type: String,
      enum: ['scheduled', 'pending', 'in-progress', 'pending-verification', 're-clean-required', 'completed', 'cancelled'],
      required: true,
      default: 'scheduled',
    },
    seedKey: { type: String, unique: true, sparse: true, select: false },
  },
  { timestamps: true },
)

cleaningTaskSchema.index({ scheduledAt: 1, status: 1 })
cleaningTaskSchema.index({ assignedWorker: 1, status: 1 })
cleaningTaskSchema.index(
  { schedule: 1, occurrenceAt: 1 },
  { unique: true, partialFilterExpression: { schedule: { $exists: true }, occurrenceAt: { $exists: true } } },
)
cleaningTaskSchema.index({ assignedContractor: 1, status: 1, scheduledAt: 1 })
cleaningTaskSchema.index({ complaint: 1 }, { unique: true, partialFilterExpression: { complaint: { $exists: true } } })

export default mongoose.model('CleaningTask', cleaningTaskSchema)
