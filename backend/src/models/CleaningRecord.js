import mongoose from 'mongoose'

const cleaningRecordSchema = new mongoose.Schema(
  {
    resource: { type: mongoose.Schema.Types.ObjectId, ref: 'CampusResource', required: true },
    task: { type: mongoose.Schema.Types.ObjectId, ref: 'CleaningTask' },
    submission: { type: mongoose.Schema.Types.ObjectId, ref: 'TaskSubmission' },
    performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    completedAt: { type: Date, required: true },
    hygieneScore: { type: Number, min: 0, max: 100 },
    notes: { type: String, trim: true, maxlength: 500 },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    verifiedAt: { type: Date },
    seedKey: { type: String, unique: true, sparse: true, select: false },
  },
  { timestamps: true },
)

cleaningRecordSchema.index({ resource: 1, completedAt: -1 })
cleaningRecordSchema.index({ performedBy: 1, completedAt: -1 })
cleaningRecordSchema.index(
  { task: 1, submission: 1 },
  { unique: true, partialFilterExpression: { submission: { $exists: true } } },
)

export default mongoose.model('CleaningRecord', cleaningRecordSchema)
