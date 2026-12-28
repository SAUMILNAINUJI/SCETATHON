import mongoose from 'mongoose'

export const USER_ROLES = ['admin', 'supervisor', 'contractor', 'worker', 'student', 'faculty']
export const APPROVAL_ROLES = ['supervisor', 'contractor', 'worker']
export const USER_STATUSES = ['pending', 'active', 'rejected', 'suspended']
export const SUPPORTED_LANGUAGES = ['en', 'gu', 'hi']

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: USER_ROLES,
      required: true,
    },
    status: {
      type: String,
      enum: USER_STATUSES,
      required: true,
      default: 'active',
    },
    phone: {
      type: String,
      trim: true,
      maxlength: 24,
    },
    mobile: {
      type: String,
      trim: true,
      unique: true,
      sparse: true,
      match: /^[0-9]{10}$/,
    },
    mobileVerified: {
      type: Boolean,
      default: false,
    },
    otpHash: {
      type: String,
      select: false,
    },
    otpExpiresAt: {
      type: Date,
      select: false,
    },
    otpAttempts: {
      type: Number,
      default: 0,
      select: false,
    },
    preferredLanguage: {
      type: String,
      enum: SUPPORTED_LANGUAGES,
      default: 'en',
    },
    employeeId: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: 32,
    },
    contractor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    assignedAreas: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CampusResource',
    }],
    authVersion: {
      type: Number,
      default: 0,
      select: false,
    },
    passwordResetTokenHash: {
      type: String,
      select: false,
    },
    passwordResetExpiresAt: {
      type: Date,
      select: false,
    },
  },
  { timestamps: true },
)

userSchema.index({ role: 1, status: 1 })
userSchema.index({ employeeId: 1 }, { unique: true, sparse: true })

export default mongoose.model('User', userSchema)
