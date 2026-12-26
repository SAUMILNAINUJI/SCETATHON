import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    staffId: { type: String, unique: true, sparse: true, trim: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: {
      type: String,
      enum: ['Admin', 'Supervisor', 'Contractor', 'Worker', 'Campus'],
      required: true,
    },
    block: { type: String, default: 'All' },
    phone: { type: String, default: '' },
    contractorId: { type: String, default: '' },
  },
  { timestamps: true }
);

export const User = mongoose.model('User', userSchema);
