import mongoose from 'mongoose'

const photoSchema = new mongoose.Schema(
  {
    filename: { type: String, required: true },
    path: { type: String, required: true },
    mimeType: { type: String, required: true, enum: ['image/jpeg', 'image/png', 'image/webp'] },
    size: { type: Number, required: true, min: 1 },
    stage: { type: String, enum: ['before', 'during', 'after'], default: 'after' },
  },
  { _id: false },
)

const taskSubmissionSchema = new mongoose.Schema(
  {
    task: { type: mongoose.Schema.Types.ObjectId, ref: 'CleaningTask', required: true },
    resource: { type: mongoose.Schema.Types.ObjectId, ref: 'CampusResource', required: true },
    worker: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    attempt: { type: Number, required: true, min: 1 },
    startedAt: { type: Date, required: true },
    resourceVerifiedAt: { type: Date, required: true },
    qrResourceId: { type: String, required: true, trim: true, maxlength: 64 },
    submittedAt: { type: Date, required: true },
    checklist: {
      floorsCleaned: { type: Boolean, required: true },
      surfacesSanitized: { type: Boolean, required: true },
      wasteDisposed: { type: Boolean, required: true },
      suppliesChecked: { type: Boolean, required: true },
    },
    beforePhotos: { type: [photoSchema], default: [], validate: [(photos) => photos.length <= 2, 'Upload no more than two before-cleaning photos.'] },
    afterPhotos: { type: [photoSchema], required: true, validate: [(photos) => photos.length >= 1 && photos.length <= 2, 'Upload one or two after-cleaning photos.'] },
    stage: { type: String, enum: ['before', 'during', 'after'], default: 'after' },
    hygieneScore: { type: Number, min: 0, max: 100 },
    remarks: { type: String, trim: true, maxlength: 500, default: '' },
    status: {
      type: String,
      enum: ['pending-verification', 're-clean-requested', 'rejected', 'verified'],
      required: true,
      default: 'pending-verification',
    },
    reCleanReason: { type: String, trim: true, maxlength: 500 },
    reCleanRequestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    reCleanRequestedAt: { type: Date },
    rejectionReason: { type: String, trim: true, maxlength: 500 },
    rejectedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    rejectedAt: { type: Date },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    verifiedAt: { type: Date },
    contractorReview: {
      status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
      reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      reviewedAt: { type: Date, default: null },
      reason: { type: String, trim: true, maxlength: 500, default: '' },
    },
    clientRequestId: { type: String, trim: true, maxlength: 120, unique: true, sparse: true },
    actionAt: { type: Date },
    uploadedAt: { type: Date },
  },
  { timestamps: true },
)

taskSubmissionSchema.index({ task: 1, attempt: 1 }, { unique: true })
taskSubmissionSchema.index({ worker: 1, submittedAt: -1 })
taskSubmissionSchema.index({ status: 1, submittedAt: -1 })

export default mongoose.model('TaskSubmission', taskSubmissionSchema)
