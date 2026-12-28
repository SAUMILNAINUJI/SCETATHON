import multer from 'multer'

const acceptedMimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp'])
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 4 * 1024 * 1024,
    files: 4,
    fields: 8,
    fieldSize: 12 * 1024,
  },
  fileFilter(req, file, callback) {
    if (!acceptedMimeTypes.has(file.mimetype)) {
      const error = new Error('Photos must be JPEG, PNG, or WebP images.')
      error.statusCode = 400
      return callback(error)
    }
    return callback(null, true)
  },
})

export const cleaningEvidenceUpload = upload.fields([
  { name: 'beforePhotos', maxCount: 2 },
  { name: 'afterPhotos', maxCount: 2 },
])
