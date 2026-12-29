import mongoose from 'mongoose'

const postPhotoSchema = new mongoose.Schema(
  {
    source: { type: String, enum: ['complaint', 'cleaning', 'post'], required: true },
    filename: { type: String, required: true },
    mimeType: { type: String, enum: ['image/jpeg', 'image/png', 'image/webp'], required: true },
    label: { type: String, trim: true, maxlength: 120, default: '' },
  },
  { _id: false },
)

const postCommentSchema = new mongoose.Schema(
  {
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    text: { type: String, required: true, trim: true, maxlength: 500 },
  },
  { timestamps: true },
)

const postSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, required: true, trim: true, maxlength: 2000 },
    locationLabel: { type: String, trim: true, maxlength: 160, default: '' },
    blockName: { type: String, trim: true, maxlength: 120, default: '' },
    resourceCode: { type: String, trim: true, maxlength: 64, default: '' },
    teamLabel: { type: String, trim: true, maxlength: 160, default: '' },
    highlightBadge: { type: String, trim: true, maxlength: 60, default: '' },
    completedAt: { type: Date, required: true, default: Date.now },
    complaint: { type: mongoose.Schema.Types.ObjectId, ref: 'Complaint', default: null },
    task: { type: mongoose.Schema.Types.ObjectId, ref: 'CleaningTask', default: null },
    resource: { type: mongoose.Schema.Types.ObjectId, ref: 'CampusResource', default: null },
    beforePhotos: { type: [postPhotoSchema], default: [] },
    afterPhotos: { type: [postPhotoSchema], default: [] },
    publishedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    likes: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], default: [] },
    comments: { type: [postCommentSchema], default: [] },
  },
  { timestamps: true },
)

postSchema.index({ createdAt: -1 })

export default mongoose.model('Post', postSchema)
