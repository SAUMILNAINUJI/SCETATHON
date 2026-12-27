import multer from 'multer'

const acceptedMimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp'])
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 4 * 1024 * 1024,
    files: 3,
    fields: 3,
    fieldSize: 12 * 1024,
  },
  fileFilter(req, file, callback) {
    if (!acceptedMimeTypes.has(file.mimetype)) {
      const error = new Error('Complaint photos must be JPEG, PNG, or WebP images.')
      error.statusCode = 400
      return callback(error)
    }
    return callback(null, true)
  },
})

export const complaintPhotoUpload = upload.array('photos', 3)
