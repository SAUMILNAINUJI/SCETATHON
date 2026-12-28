import mongoose from 'mongoose'

const rowErrorSchema = new mongoose.Schema(
  {
    row: { type: Number, required: true, min: 1 },
    messages: { type: [String], required: true },
  },
  { _id: false },
)

const staffImportSchema = new mongoose.Schema(
  {
    fileName: { type: String, required: true, maxlength: 120 },
    importedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    totalRows: { type: Number, required: true, min: 0 },
    importedRows: { type: Number, required: true, min: 0 },
    failedRows: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ['completed', 'partial', 'failed'], required: true },
    roleCounts: {
      worker: { type: Number, default: 0 },
      contractor: { type: Number, default: 0 },
      supervisor: { type: Number, default: 0 },
    },
    rowErrors: { type: [rowErrorSchema], default: [] },
  },
  { timestamps: true },
)

staffImportSchema.index({ createdAt: -1 })

export default mongoose.model('StaffImport', staffImportSchema)
