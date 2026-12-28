import { Router } from 'express'
import { analyticsDashboard, complaintHotspots, downloadAnalyticsReport } from '../controllers/analyticsController.js'
import { authenticate, authorize } from '../middleware/authenticate.js'

const router = Router()

router.use(authenticate, authorize('admin', 'supervisor'))
router.get('/', analyticsDashboard)
router.get('/hotspots', complaintHotspots)
router.get('/reports/:type', downloadAnalyticsReport)

export default router
