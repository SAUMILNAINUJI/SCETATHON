import mongoose from 'mongoose'

const complaintNotificationSchema = new mongoose.Schema(
  {
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    complaint: { type: mongoose.Schema.Types.ObjectId, ref: 'Complaint', required: true },
    type: {
      type: String,
      enum: ['submitted', 'assigned', 'updated', 'overdue', 'escalated', 'linked', 'reopened', 'rejected', 'resolved'],
      required: true,
    },
    message: { type: String, required: true, trim: true, maxlength: 240 },
    readAt: { type: Date },
  },
  { timestamps: true },
)

complaintNotificationSchema.index({ recipient: 1, readAt: 1, createdAt: -1 })

export default mongoose.model('ComplaintNotification', complaintNotificationSchema)
