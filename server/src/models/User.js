import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    staffId: { type: String, unique: true, sparse: true, trim: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, unique: true, sparse: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    mustChangePassword: { type: Boolean, default: false },
    isVerified: { type: Boolean, default: true },
    campusSubRole: { type: String, enum: ['Student', 'Faculty', 'Staff'], default: 'Student' },
    role: {
      type: String,
      enum: ['Admin', 'Supervisor', 'Contractor', 'Worker', 'Campus'],
      required: true,
      index: true,
    },
    block: { type: String, default: 'All', index: true },
    phone: { type: String, unique: true, sparse: true, trim: true },
    contractorId: { type: String, default: '' },
  },
  { timestamps: true }
);

export const User = mongoose.model('User', userSchema);
