import cors from 'cors'
import cookieParser from 'cookie-parser'
import express from 'express'
import helmet from 'helmet'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js'
import analyticsRouter from './routes/analytics.js'
import adminRouter from './routes/admin.js'
import authRouter from './routes/auth.js'
import complaintRouter from './routes/complaints.js'
import healthRouter from './routes/health.js'
import postsRouter from './routes/posts.js'
import taskRouter from './routes/tasks.js'
import workspaceRouter from './routes/workspaces.js'

const currentDirectory = path.dirname(fileURLToPath(import.meta.url))
const uploadsDirectory = path.resolve(currentDirectory, '../uploads')

export function createApp({ clientOrigin = 'http://localhost:5173' } = {}) {
  const app = express()

  app.disable('x-powered-by')
  app.use(helmet())
  app.use(cors({ origin: clientOrigin, credentials: true }))
  app.use(cookieParser())
  app.use(express.json({ limit: '1mb' }))
  app.use((req, res, next) => {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      req.body = {}
    }
    next()
  })
  app.use('/uploads/cleaning', (req, res) => {
    res.status(404).json({ status: 'error', message: 'Cleaning photos require task authorization.' })
  })
  app.use('/uploads/complaints', (req, res) => {
    res.status(404).json({ status: 'error', message: 'Complaint photos require complaint authorization.' })
  })
  app.use('/uploads', express.static(uploadsDirectory, { fallthrough: false }))
  app.use('/api/health', healthRouter)
  app.use('/api/auth', authRouter)
  app.use('/api/analytics', analyticsRouter)
  app.use('/api/admin', adminRouter)
  app.use('/api/tasks', taskRouter)
  app.use('/api/complaints', complaintRouter)
  app.use('/api/posts', postsRouter)
  app.use('/api/workspaces', workspaceRouter)
  app.use(notFoundHandler)
  app.use(errorHandler)

  return app
}
