import mongoose from 'mongoose'
import CleaningRecord from '../models/CleaningRecord.js'

export async function connectDatabase(uri) {
  if (!uri) {
    throw new Error('MONGODB_URI is required to start the API server.')
  }

  await mongoose.connect(uri)
  await CleaningRecord.syncIndexes()
  return mongoose.connection
}
