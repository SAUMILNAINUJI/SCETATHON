import { Router } from 'express'
import { authenticate, authorize } from '../middleware/authenticate.js'
import { USER_ROLES } from '../models/User.js'

const router = Router()
const roleDetails = {
  admin: { title: 'Administrator workspace', description: 'Manage campus access, account approvals, and account security.' },
  supervisor: { title: 'Supervisor workspace', description: 'Review cleaning submissions, monitor complaint resolution, and follow the campus audit trail.' },
  contractor: { title: 'Contractor workspace', description: 'Your approved contractor account is ready for campus operations.' },
  worker: { title: 'Worker workspace', description: 'Your approved worker account is ready for campus operations.' },
  student: { title: 'Student workspace', description: 'Your student account is ready to participate in the SCET community.' },
  faculty: { title: 'Faculty workspace', description: 'Your faculty account is ready to participate in the SCET community.' },
}

for (const role of USER_ROLES) {
  router.get(`/${role}`, authenticate, authorize(role), (req, res) => {
    res.json({
      status: 'ok',
      role,
      workspace: roleDetails[role],
    })
  })
}

export default router
