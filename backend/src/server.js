import 'dotenv/config'
import { createApp } from './app.js'
import { connectDatabase } from './config/database.js'
import { generateScheduledTasks } from './services/cleaningScheduler.js'
import { escalateOverdueComplaints } from './services/complaintWorkflow.js'

const port = Number(process.env.PORT ?? 5000)
const app = createApp({ clientOrigin: process.env.CLIENT_ORIGIN })

try {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET must be set to a secret of at least 32 characters.')
  }

  const connection = await connectDatabase(process.env.MONGODB_URI)
  const taskGenerationTimer = setInterval(() => {
    generateScheduledTasks()
      .then(({ generated, skippedInactiveContractors }) => {
        if (generated) console.log(`Generated ${generated} scheduled cleaning task(s).`)
        if (skippedInactiveContractors) console.warn(`Skipped ${skippedInactiveContractors} schedule(s) assigned to inactive contractors.`)
      })
      .catch((error) => console.error('Automatic cleaning task generation failed:', error))
  }, 60 * 60 * 1000)
  const complaintEscalationTimer = setInterval(() => {
    escalateOverdueComplaints()
      .then(({ supervisorEscalations, adminEscalations }) => {
        if (supervisorEscalations || adminEscalations) {
          console.log(`Escalated ${supervisorEscalations} complaint(s) to supervisors and ${adminEscalations} to administrators.`)
        }
      })
      .catch((error) => console.error('Automatic complaint escalation failed:', error))
  }, 5 * 60 * 1000)
  taskGenerationTimer.unref()
  complaintEscalationTimer.unref()
  escalateOverdueComplaints()
    .then(({ supervisorEscalations, adminEscalations }) => {
      if (supervisorEscalations || adminEscalations) {
        console.log(`Escalated ${supervisorEscalations} complaint(s) to supervisors and ${adminEscalations} to administrators.`)
      }
    })
    .catch((error) => console.error('Initial complaint escalation check failed:', error))
  generateScheduledTasks()
    .then(({ generated, skippedInactiveContractors }) => {
      if (generated) console.log(`Generated ${generated} scheduled cleaning task(s).`)
      if (skippedInactiveContractors) console.warn(`Skipped ${skippedInactiveContractors} schedule(s) assigned to inactive contractors.`)
    })
    .catch((error) => console.error('Initial cleaning task generation failed:', error))

  const server = app.listen(port, () => {
    console.log(`i-Swachh API listening on port ${port}`)
  })

  async function shutdown(signal) {
    console.log(`${signal} received; shutting down gracefully.`)
    clearInterval(taskGenerationTimer)
    clearInterval(complaintEscalationTimer)
    server.close(async (error) => {
      if (error) {
        console.error('Failed to close the HTTP server cleanly.', error)
        process.exitCode = 1
      }

      await connection.close()
      process.exit()
    })
  }

  process.on('SIGINT', () => shutdown('SIGINT'))
  process.on('SIGTERM', () => shutdown('SIGTERM'))
} catch (error) {
  console.error('Unable to start i-Swachh API:', error.message)
  process.exitCode = 1
}
