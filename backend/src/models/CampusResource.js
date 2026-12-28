import mongoose from 'mongoose'

export const RESOURCE_TYPES = [
  'building',
  'block',
  'floor',
  'classroom',
  'washroom',
  'laboratory',
  'facility',
]

export const CLEANING_FREQUENCIES = [
  'multiple-daily',
  'daily',
  'twice-weekly',
  'weekly',
  'fortnightly',
  'monthly',
  'custom',
]

const resourceSchema = new mongoose.Schema(
  {
    resourceId: {
      type: String,
      required: true,
      unique: true,
      immutable: true,
      trim: true,
      uppercase: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    type: {
      type: String,
      required: true,
      enum: RESOURCE_TYPES,
      immutable: true,
    },
    parent: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CampusResource',
      default: null,
    },
    cleaningFrequency: {
      type: String,
      required: true,
      enum: CLEANING_FREQUENCIES,
      default: 'daily',
    },
    usageScore: {
      type: Number,
      min: 0,
      max: 100,
      default: 50,
    },
    customFrequencyDays: {
      type: Number,
      min: 1,
      max: 365,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    seedKey: {
      type: String,
      unique: true,
      sparse: true,
      select: false,
    },
  },
  { timestamps: true },
)

resourceSchema.index({ type: 1, parent: 1 })
resourceSchema.index({ name: 'text', resourceId: 'text' })

export default mongoose.model('CampusResource', resourceSchema)
