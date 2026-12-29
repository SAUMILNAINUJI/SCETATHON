import { Router } from 'express'
import { listUsers, reviewApproval, updateAccountStatus } from '../controllers/adminController.js'
import { adminDashboard } from '../controllers/dashboardController.js'
import { assignTaskContractor } from '../controllers/taskController.js'
import { createManualTask, generateTasksNow, listCleaningSchedules, saveCleaningSchedule } from '../controllers/scheduleController.js'
import {
  createResource,
  deleteResource,
  getResource,
  listResources,
  recentActivities,
  resourceQrCode,
  resourceTree,
  updateResource,
} from '../controllers/resourceController.js'
import {
  createStaff,
  listStaff,
  staffPerformance,
  updateStaff,
} from '../controllers/staffController.js'
import {
  importStaffRecords,
  listStaffImports,
  previewStaffImport,
} from '../controllers/staffImportController.js'
import { authenticate, authorize } from '../middleware/authenticate.js'
import { requireSameOrigin } from '../middleware/requireSameOrigin.js'

const router = Router()

router.use(authenticate, authorize('admin'))
router.get('/dashboard', adminDashboard)
router.get('/schedules', listCleaningSchedules)
router.put('/schedules', requireSameOrigin, saveCleaningSchedule)
router.post('/schedules/generate', requireSameOrigin, generateTasksNow)
router.post('/tasks', requireSameOrigin, createManualTask)
router.patch('/tasks/:taskId/contractor', requireSameOrigin, assignTaskContractor)
router.get('/activities', recentActivities)
router.get('/users', listUsers)
router.patch('/users/:userId/approval/:decision', requireSameOrigin, reviewApproval)
router.patch('/users/:userId/status', requireSameOrigin, updateAccountStatus)
router.get('/resources/tree', resourceTree)
router.get('/resources', listResources)
router.post('/resources', requireSameOrigin, createResource)
router.get('/resources/:resourceId/qr', resourceQrCode)
router.get('/resources/:resourceId', getResource)
router.patch('/resources/:resourceId', requireSameOrigin, updateResource)
router.delete('/resources/:resourceId', requireSameOrigin, deleteResource)
router.get('/staff', listStaff)
router.post('/staff/import/preview', requireSameOrigin, previewStaffImport)
router.post('/staff/import', requireSameOrigin, importStaffRecords)
router.get('/staff/imports', listStaffImports)
router.post('/staff', requireSameOrigin, createStaff)
router.get('/staff/:staffId/performance', staffPerformance)
router.patch('/staff/:staffId', requireSameOrigin, updateStaff)

export default router
