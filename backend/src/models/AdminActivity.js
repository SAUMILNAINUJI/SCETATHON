import mongoose from 'mongoose'

const adminActivitySchema = new mongoose.Schema(
  {
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    action: { type: String, required: true, trim: true, maxlength: 40 },
    description: { type: String, required: true, trim: true, maxlength: 240 },
    targetType: { type: String, enum: ['resource', 'staff', 'account'], required: true },
    targetId: { type: mongoose.Schema.Types.ObjectId },
    seedKey: { type: String, unique: true, sparse: true, select: false },
  },
  { timestamps: true },
)

adminActivitySchema.index({ createdAt: -1 })

export default mongoose.model('AdminActivity', adminActivitySchema)
