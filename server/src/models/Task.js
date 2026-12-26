import mongoose from 'mongoose';

const taskSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    resourceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Resource', required: true, index: true },
    block: { type: String, required: true, index: true },
    assignedTo: { type: String, default: '', index: true },
    contractorId: { type: String, default: '', index: true },
    status: {
      type: String,
      enum: ['pending', 'in_progress', 'completed', 'verified', 'rejected'],
      default: 'pending',
      index: true,
    },
    priority: { type: String, enum: ['low', 'normal', 'high'], default: 'normal' },
    dueTime: { type: String, default: '17:00' },
    beforePhotoUrl: { type: String, default: '' },
    afterPhotoUrl: { type: String, default: '' },
    checklistDone: [{ type: String }],
    rejectionCount: { type: Number, default: 0 },
    rejectionReason: { type: String, default: '' },
    escalatedToAdmin: { type: Boolean, default: false },
    scheduledDate: { type: String, default: () => new Date().toISOString().slice(0, 10) },
  },
  { timestamps: true }
);

export const Task = mongoose.model('Task', taskSchema);
