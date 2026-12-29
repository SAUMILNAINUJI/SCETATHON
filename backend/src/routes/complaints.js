import { Router } from 'express'
import {
  addComplaintUpdate,
  assignComplaint,
  confirmComplaintResolution,
  createComplaint,
  endorseComplaint,
  getComplaint,
  getComplaintPolicySettings,
  inspectComplaint,
  linkComplaint,
  listActiveResourceComplaints,
  listComplaintContractors,
  listEndorsementCandidates,
  listComplaintNotifications,
  listComplaintResources,
  listComplaints,
  listComplaintAuditEvents,
  listSupervisors,
  markComplaintNotificationRead,
  rejectComplaint,
  reopenComplaint,
  resolveComplaintResource,
  serveComplaintPhoto,
  serveComplaintResultPhoto,
  updateComplaintPolicySettings,
  updateComplaintStatus,
  verifyAndCompleteComplaint,
} from '../controllers/complaintController.js'
import { postUploadMiddleware } from '../controllers/postController.js'
import { authenticate, authorize } from '../middleware/authenticate.js'
import { complaintPhotoUpload } from '../middleware/complaintPhotoUpload.js'
import { requireSameOrigin } from '../middleware/requireSameOrigin.js'

const router = Router()
router.use(authenticate, authorize('admin', 'supervisor', 'contractor', 'worker', 'student', 'faculty'))

router.get('/resources', listComplaintResources)
router.get('/resources/resolve', resolveComplaintResource)
router.get('/resource-active', authorize('student', 'faculty', 'admin', 'supervisor'), listActiveResourceComplaints)
router.get('/endorsement-candidates', authorize('student', 'faculty'), listEndorsementCandidates)
router.get('/policy', getComplaintPolicySettings)
router.patch('/policy', authorize('admin'), requireSameOrigin, updateComplaintPolicySettings)
router.get('/supervisors', authorize('admin', 'supervisor'), listSupervisors)
router.get('/notifications', listComplaintNotifications)
router.patch('/notifications/:notificationId/read', requireSameOrigin, markComplaintNotificationRead)
router.get('/:complaintId/contractors', authorize('admin', 'supervisor'), listComplaintContractors)
router.get('/:complaintId/submissions/:submissionId/photos/:filename', authorize('admin', 'supervisor', 'contractor', 'worker', 'student', 'faculty'), serveComplaintResultPhoto)
router.get('/:complaintId/photos/:filename', serveComplaintPhoto)
router.get('/', listComplaints)
router.post('/', authorize('student', 'faculty'), requireSameOrigin, complaintPhotoUpload, createComplaint)
router.get('/:complaintId', getComplaint)
router.get('/:complaintId/audit', authorize('admin', 'supervisor'), listComplaintAuditEvents)
router.get('/:complaintId/inspect', authorize('admin', 'supervisor', 'contractor', 'worker'), inspectComplaint)
router.post('/:complaintId/verify-complete', authorize('admin', 'supervisor'), requireSameOrigin, postUploadMiddleware, verifyAndCompleteComplaint)
router.patch('/:complaintId/assign', authorize('admin', 'supervisor'), requireSameOrigin, assignComplaint)
router.post('/:complaintId/reject', authorize('admin', 'supervisor'), requireSameOrigin, rejectComplaint)
router.patch('/:complaintId/status', authorize('admin', 'supervisor'), requireSameOrigin, updateComplaintStatus)
router.post('/:complaintId/updates', authorize('admin', 'supervisor'), requireSameOrigin, addComplaintUpdate)
router.patch('/:complaintId/link', authorize('admin', 'supervisor'), requireSameOrigin, linkComplaint)
router.post('/:complaintId/endorse', authorize('student', 'faculty'), requireSameOrigin, endorseComplaint)
router.post('/:complaintId/confirm', authorize('student', 'faculty'), requireSameOrigin, confirmComplaintResolution)
router.post('/:complaintId/reopen', authorize('student', 'faculty'), requireSameOrigin, reopenComplaint)

export default router
