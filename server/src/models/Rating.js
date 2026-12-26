import mongoose from 'mongoose';

const ratingSchema = new mongoose.Schema(
  {
    resourceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Resource', required: true },
    block: { type: String, required: true },
    rating: { type: String, enum: ['happy', 'neutral', 'sad'], required: true },
    comment: { type: String, default: '' },
  },
  { timestamps: true }
);

export const Rating = mongoose.model('Rating', ratingSchema);
