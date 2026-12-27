import mongoose from 'mongoose'
import { COMPLAINT_CATEGORIES } from './Complaint.js'

const defaultResolutionHours = Object.fromEntries(COMPLAINT_CATEGORIES.map((category) => [category, 24]))

const complaintPolicySchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: 'default' },
    resolutionHours: {
      type: Map,
      of: { type: Number, min: 1, max: 720 },
      default: defaultResolutionHours,
    },
    escalationAfterHours: { type: Number, min: 1, max: 720, default: 24 },
  },
  { timestamps: true },
)

export default mongoose.model('ComplaintPolicy', complaintPolicySchema)
