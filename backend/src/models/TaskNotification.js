import mongoose from 'mongoose'

const taskNotificationSchema = new mongoose.Schema(
  {
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    task: { type: mongoose.Schema.Types.ObjectId, ref: 'CleaningTask', required: true },
    type: {
      type: String,
      enum: ['task-assigned', 'task-submitted', 're-clean-requested', 'task-verified'],
      required: true,
    },
    message: { type: String, required: true, trim: true, maxlength: 240 },
    assignmentVersion: { type: Number, required: true, default: 0 },
    readAt: { type: Date },
  },
  { timestamps: true },
)

taskNotificationSchema.index(
  { recipient: 1, task: 1, type: 1, assignmentVersion: 1 },
  { unique: true },
)
taskNotificationSchema.index({ recipient: 1, readAt: 1, createdAt: -1 })

export default mongoose.model('TaskNotification', taskNotificationSchema)
