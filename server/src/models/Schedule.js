import mongoose from 'mongoose';

const scheduleSchema = new mongoose.Schema(
  {
    resourceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Resource', required: true, unique: true },
    frequency: { type: String, enum: ['Twice Daily', 'Every 4 Hours', 'Daily', 'Weekly'], default: 'Twice Daily' },
    checklist: [{ type: String }],
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Schedule = mongoose.model('Schedule', scheduleSchema);
