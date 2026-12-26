import mongoose from 'mongoose';

const complaintSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    resourceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Resource', required: true, index: true },
    block: { type: String, required: true, index: true },
    category: { type: String, required: true },
    description: { type: String, default: '' },
    beforePhotoUrl: { type: String, default: '' },
    afterPhotoUrl: { type: String, default: '' },
    status: {
      type: String,
      enum: ['open', 'assigned', 'in_progress', 'resolved', 'verified', 'closed'],
      default: 'open',
      index: true,
    },
    priority: { type: String, enum: ['low', 'normal', 'high'], default: 'normal' },
    reportedBy: { type: String, required: true },
    reportedById: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    assignedTo: { type: String, default: '', index: true },
    upvotes: { type: Number, default: 1 },
    rejectionCount: { type: Number, default: 0 },
    reopenReason: { type: String, default: '' },
    supervisorReminded: { type: Boolean, default: false },
    escalatedToAdmin: { type: Boolean, default: false },
    clientId: { type: String, unique: true, sparse: true },
  },
  { timestamps: true }
);

export const Complaint = mongoose.model('Complaint', complaintSchema);
