import mongoose from 'mongoose'

const cleaningScheduleSchema = new mongoose.Schema(
  {
    resource: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CampusResource',
      required: true,
      unique: true,
    },
    startAt: { type: Date, required: true },
    daysOfWeek: [{ type: Number, min: 0, max: 6 }],
    assignedContractor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    enabled: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
)

cleaningScheduleSchema.index({ enabled: 1, startAt: 1 })

export default mongoose.model('CleaningSchedule', cleaningScheduleSchema)
