export function notFoundHandler(req, res, next) {
  res.status(404).json({
    status: 'error',
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  })
}

export function errorHandler(error, req, res, next) {
  const statusCode = Number.isInteger(error.statusCode)
    ? error.statusCode
    : Number.isInteger(error.status)
      ? error.status
      : error.name === 'MulterError'
        ? 400
      : error.name === 'ValidationError' || error.name === 'CastError'
        ? 400
        : error.code === 11000
          ? 409
          : 500

  if (statusCode >= 500) {
    console.error(error)
  }

  const code = statusCode >= 500
    ? 'SERVER_ERROR'
    : error.name === 'MulterError' && error.code === 'LIMIT_FILE_SIZE'
      ? 'UPLOAD_TOO_LARGE'
      : error.name === 'MulterError' && error.code === 'LIMIT_FILE_COUNT'
        ? 'UPLOAD_TOO_MANY'
        : error.name === 'MulterError' && error.code === 'LIMIT_FIELD_COUNT'
          ? 'UPLOAD_TOO_MANY_FIELDS'
          : error.code === 11000
            ? 'DUPLICATE_ENTRY'
            : error.errorCode || 'REQUEST_FAILED'

  res.status(statusCode).json({
    status: 'error',
    code,
    message: statusCode >= 500
      ? 'An unexpected server error occurred.'
      : error.name === 'MulterError' && error.code === 'LIMIT_FILE_SIZE'
        ? 'Each uploaded photo must be 4 MB or smaller.'
        : error.name === 'MulterError' && error.code === 'LIMIT_FILE_COUNT'
          ? 'The upload contains too many photos.'
          : error.message,
  })
}
