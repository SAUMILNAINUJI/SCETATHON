import mongoose from 'mongoose';

const settingSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    resourceTypes: { type: [String], default: ['Toilet', 'Classroom', 'Lab'] },
    escalationLimits: {
      highMinutes: { type: Number, default: 30 },
      normalMinutes: { type: Number, default: 120 },
      lowMinutes: { type: Number, default: 240 },
    },
  },
  { timestamps: true }
);

export const Setting = mongoose.model('Setting', settingSchema);
