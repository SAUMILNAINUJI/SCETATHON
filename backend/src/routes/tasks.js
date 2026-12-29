import { Router } from 'express'
import {
  assignTaskWorker,
  completeTask,
  contractorReviewEvidence,
  requestReclean,
  serveTaskPhoto,
  startTaskCleaning,
  submitTaskCleaning,
  taskDashboard,
  verifyResourceForTask,
  verifyTaskSubmission,
  listEligibleWorkers,
  listTaskNotifications,
  listTaskAuditEvents,
  listTasks,
  markTaskNotificationRead,
} from '../controllers/taskController.js'
import { cleaningEvidenceUpload } from '../middleware/cleaningEvidenceUpload.js'
import { authenticate, authorize } from '../middleware/authenticate.js'
import { requireSameOrigin } from '../middleware/requireSameOrigin.js'

const router = Router()

router.use(authenticate, authorize('admin', 'supervisor', 'contractor', 'worker'))
router.get('/submissions/:submissionId/photos/:filename', authorize('admin', 'supervisor', 'contractor', 'worker'), serveTaskPhoto)
router.get('/dashboard', authorize('contractor', 'worker', 'supervisor'), taskDashboard)
router.get('/audit', authorize('admin', 'supervisor'), listTaskAuditEvents)
router.get('/notifications', listTaskNotifications)
router.patch('/notifications/:notificationId/read', requireSameOrigin, markTaskNotificationRead)
router.get('/eligible-workers', authorize('admin', 'supervisor', 'contractor'), listEligibleWorkers)
router.get('/', listTasks)
router.patch('/:taskId/assign-worker', authorize('admin', 'supervisor', 'contractor'), requireSameOrigin, assignTaskWorker)
router.post('/:taskId/verify-resource', authorize('worker'), requireSameOrigin, verifyResourceForTask)
router.post('/:taskId/start', authorize('worker'), requireSameOrigin, startTaskCleaning)
router.post('/:taskId/submit', authorize('worker'), requireSameOrigin, cleaningEvidenceUpload, submitTaskCleaning)
router.patch('/:taskId/reclean', authorize('contractor'), requireSameOrigin, requestReclean)
router.patch('/:taskId/contractor-review', authorize('contractor'), requireSameOrigin, contractorReviewEvidence)
router.patch('/:taskId/verify', authorize('admin', 'supervisor'), requireSameOrigin, verifyTaskSubmission)
router.patch('/:taskId/complete', authorize('worker'), requireSameOrigin, completeTask)

export default router
