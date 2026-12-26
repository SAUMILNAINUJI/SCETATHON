import mongoose from 'mongoose';

const resourceSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, trim: true },
    block: { type: String, required: true, trim: true },
    floor: { type: String, required: true, trim: true },
    roomNumber: { type: String, default: '', trim: true },
    name: { type: String, required: true, trim: true },
    type: { type: String, required: true, trim: true },
    qrCode: { type: String, required: true, unique: true },
  },
  { timestamps: true }
);

export const Resource = mongoose.model('Resource', resourceSchema);
