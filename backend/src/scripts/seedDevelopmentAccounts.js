import 'dotenv/config'
import bcrypt from 'bcrypt'
import { connectDatabase } from '../config/database.js'
import AuditEvent from '../models/AuditEvent.js'
import AdminActivity from '../models/AdminActivity.js'
import CampusResource from '../models/CampusResource.js'
import CleaningRecord from '../models/CleaningRecord.js'
import CleaningSchedule from '../models/CleaningSchedule.js'
import CleaningTask from '../models/CleaningTask.js'
import Complaint from '../models/Complaint.js'
import ComplaintPolicy from '../models/ComplaintPolicy.js'
import TaskNotification from '../models/TaskNotification.js'
import User from '../models/User.js'

const demoPassword = 'CampusDemo@2026'
const accounts = [
  { fullName: 'i-Swachh Administrator', email: 'admin@iswachh.test', role: 'admin' },
  { fullName: 'SCET Supervisor', email: 'supervisor@iswachh.test', role: 'supervisor' },
  { fullName: 'Campus Contractor', email: 'contractor@iswachh.test', role: 'contractor' },
  { fullName: 'Campus Worker', email: 'worker@iswachh.test', role: 'worker' },
  { fullName: 'SCET Student', email: 'student@iswachh.test', role: 'student' },
  { fullName: 'SCET Faculty', email: 'faculty@iswachh.test', role: 'faculty' },
]

const resourceSeeds = [
  { seedKey: 'demo-academic-building', resourceId: 'SCET-BLD-ACADEMIC-A', name: 'Academic Building A', type: 'building', usageScore: 90 },
  { seedKey: 'demo-academic-block', resourceId: 'SCET-BLK-ACADEMIC-A', name: 'Academic Block A', type: 'block', parentKey: 'demo-academic-building', usageScore: 85 },
  { seedKey: 'demo-academic-floor', resourceId: 'SCET-FLR-ACADEMIC-A-G', name: 'Ground floor', type: 'floor', parentKey: 'demo-academic-block', usageScore: 80 },
  { seedKey: 'demo-classroom-101', resourceId: 'SCET-CLS-A-101', name: 'Classroom 101', type: 'classroom', parentKey: 'demo-academic-floor', usageScore: 75 },
  { seedKey: 'demo-washroom-a', resourceId: 'SCET-WSH-A-G-01', name: 'Ground floor washroom', type: 'washroom', parentKey: 'demo-academic-floor', cleaningFrequency: 'multiple-daily', usageScore: 98 },
  { seedKey: 'demo-lab-102', resourceId: 'SCET-LAB-A-102', name: 'Computer Laboratory 102', type: 'laboratory', parentKey: 'demo-academic-floor', cleaningFrequency: 'weekly', usageScore: 88 },
  { seedKey: 'demo-weekly-common-area', resourceId: 'SCET-FAC-ACADEMIC-COMMON', name: 'Academic common area', type: 'facility', parentKey: 'demo-academic-floor', cleaningFrequency: 'weekly', usageScore: 72 },
  { seedKey: 'demo-student-centre', resourceId: 'SCET-BLD-STUDENT-CENTRE', name: 'Student Centre', type: 'building', usageScore: 90 },
  { seedKey: 'demo-centre-block', resourceId: 'SCET-BLK-CENTRE-MAIN', name: 'Main Block', type: 'block', parentKey: 'demo-student-centre', usageScore: 82 },
  { seedKey: 'demo-centre-floor', resourceId: 'SCET-FLR-CENTRE-G', name: 'Student Centre ground floor', type: 'floor', parentKey: 'demo-centre-block', usageScore: 80 },
  { seedKey: 'demo-canteen', resourceId: 'SCET-FAC-CANTEEN', name: 'Campus canteen', type: 'facility', parentKey: 'demo-centre-floor', cleaningFrequency: 'custom', customFrequencyDays: 2, usageScore: 95 },
  { seedKey: 'demo-custom-courtyard', resourceId: 'SCET-FAC-COURTYARD', name: 'Student centre courtyard', type: 'facility', parentKey: 'demo-centre-floor', cleaningFrequency: 'custom', customFrequencyDays: 2, usageScore: 68 },
]

function dayAtOffset(offset, hour = 9) {
  const date = new Date()
  date.setDate(date.getDate() + offset)
  date.setHours(hour, 0, 0, 0)
  return date
}

if (process.env.NODE_ENV === 'production') {
  console.error('Development demo accounts cannot be seeded in production.')
  process.exitCode = 1
} else {
  try {
    await connectDatabase(process.env.MONGODB_URI)
    const passwordHash = await bcrypt.hash(demoPassword, 12)

    for (const account of accounts) {
      await User.updateOne(
        { email: account.email },
        {
          $set: { ...account, passwordHash, status: 'active', authVersion: 0 },
          $unset: { passwordResetTokenHash: 1, passwordResetExpiresAt: 1 },
        },
        { upsert: true, runValidators: true },
      )
    }

    const resourceIds = new Map()
    for (const seed of resourceSeeds) {
      const parent = seed.parentKey ? resourceIds.get(seed.parentKey) : null
      if (seed.parentKey && !parent) throw new Error(`Missing parent resource seed: ${seed.parentKey}`)
      await CampusResource.updateOne(
        { seedKey: seed.seedKey },
        {
          $setOnInsert: {
            ...seed,
            parent,
            cleaningFrequency: seed.cleaningFrequency || 'daily',
            customFrequencyDays: seed.customFrequencyDays,
            usageScore: seed.usageScore ?? 50,
          },
        },
        { upsert: true, runValidators: true },
      )
      const resource = await CampusResource.findOne({ seedKey: seed.seedKey }).select('_id')
      resourceIds.set(seed.seedKey, resource._id)
    }

    const worker = await User.findOne({ email: 'worker@iswachh.test' }).select('_id')
    const contractor = await User.findOne({ email: 'contractor@iswachh.test' }).select('_id')
    const supervisor = await User.findOne({ email: 'supervisor@iswachh.test' }).select('_id')
    const admin = await User.findOne({ email: 'admin@iswachh.test' }).select('_id')
    const student = await User.findOne({ email: 'student@iswachh.test' }).select('_id')
    const faculty = await User.findOne({ email: 'faculty@iswachh.test' }).select('_id')
    const assignedAreas = [
      resourceIds.get('demo-academic-block'),
      resourceIds.get('demo-centre-floor'),
    ]

    await User.updateOne(
      { email: 'contractor@iswachh.test' },
      { $set: { phone: '+91 98765 43210', employeeId: 'SCET-C-001', assignedAreas } },
    )
    await User.updateOne(
      { email: 'worker@iswachh.test' },
      { $set: { phone: '+91 98765 43211', employeeId: 'SCET-W-001', contractor: contractor._id } },
    )
    await User.updateOne(
      { email: 'supervisor@iswachh.test' },
      { $set: { phone: '+91 98765 43212', employeeId: 'SCET-S-001', assignedAreas } },
    )

    for (const resourceKey of [
      'demo-washroom-a',
      'demo-classroom-101',
      'demo-lab-102',
      'demo-canteen',
      'demo-weekly-common-area',
      'demo-custom-courtyard',
    ]) {
      const resource = await CampusResource.findById(resourceIds.get(resourceKey)).select('cleaningFrequency')
      const startAt = dayAtOffset(-1, 6)
      const daysOfWeek = resource.cleaningFrequency === 'weekly' ? [startAt.getUTCDay()] : []
      await CleaningSchedule.updateOne(
        { resource: resource._id },
        {
          $setOnInsert: {
            resource: resource._id,
            startAt,
            daysOfWeek,
            assignedContractor: contractor._id,
            enabled: true,
            createdBy: admin._id,
          },
        },
        { upsert: true, runValidators: true },
      )
    }

    const demoTasks = []
    for (let daysAgo = 0; daysAgo < 7; daysAgo += 1) {
      const taskKey = `demo-completed-cleaning-${daysAgo}`
      const completedAt = dayAtOffset(-daysAgo, 8)
      const taskSchedule = dayAtOffset(-daysAgo, 7)
      await CleaningTask.updateOne(
        { seedKey: taskKey },
        {
          $setOnInsert: {
            seedKey: taskKey,
            title: daysAgo === 0 ? 'Morning washroom clean' : 'Daily washroom clean',
            resource: resourceIds.get('demo-washroom-a'),
            assignedContractor: contractor._id,
            assignedWorker: worker._id,
            scheduledAt: taskSchedule,
            completedAt,
            status: 'completed',
          },
        },
        { upsert: true, runValidators: true },
      )
      const task = await CleaningTask.findOne({ seedKey: taskKey }).select('_id')
      demoTasks.push({ task, completedAt, daysAgo })
    }

    const hygieneScores = [92, 88, 85, 90, 83, 87, 94]
    for (const { task, completedAt, daysAgo } of demoTasks) {
      await CleaningRecord.updateOne(
        { seedKey: `demo-cleaning-record-${daysAgo}` },
        {
          $setOnInsert: {
            seedKey: `demo-cleaning-record-${daysAgo}`,
            task: task._id,
            resource: resourceIds.get('demo-washroom-a'),
            performedBy: worker._id,
            completedAt,
            hygieneScore: hygieneScores[daysAgo],
            notes: 'Routine campus hygiene check completed.',
          },
        },
        { upsert: true, runValidators: true },
      )
    }

    const scheduledSeeds = [
      { seedKey: 'demo-pending-cleaning-today', title: 'Afternoon washroom clean', scheduledAt: dayAtOffset(0, 23), status: 'pending' },
      { seedKey: 'demo-overdue-cleaning', title: 'Classroom floor cleaning', scheduledAt: dayAtOffset(-1, 16), status: 'pending', resourceKey: 'demo-classroom-101' },
      { seedKey: 'demo-upcoming-cleaning', title: 'Laboratory sanitation check', scheduledAt: dayAtOffset(1, 9), status: 'scheduled', resourceKey: 'demo-lab-102' },
    ]
    for (const seed of scheduledSeeds) {
      const { resourceKey = 'demo-washroom-a', ...taskFields } = seed
      await CleaningTask.updateOne(
        { seedKey: seed.seedKey },
        {
          $setOnInsert: {
            ...taskFields,
            resource: resourceIds.get(resourceKey),
            assignedContractor: contractor._id,
            assignedWorker: worker._id,
          },
        },
        { upsert: true, runValidators: true },
      )
    }

    const assignedDemoTask = await CleaningTask.findOne({ seedKey: 'demo-pending-cleaning-today' }).select('_id assignmentVersion')
    await TaskNotification.updateOne(
      {
        recipient: worker._id,
        task: assignedDemoTask._id,
        type: 'task-assigned',
        assignmentVersion: assignedDemoTask.assignmentVersion ?? 0,
      },
      {
        $setOnInsert: { message: 'A new cleaning task has been assigned to you.' },
      },
      { upsert: true, runValidators: true },
    )

    await ComplaintPolicy.findOneAndUpdate(
      { key: 'default' },
      { $setOnInsert: { key: 'default' } },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
    )
    const complaintDueAt = new Date(Date.now() + 24 * 60 * 60 * 1000)
    await Complaint.updateOne(
      { seedKey: 'demo-open-washroom-complaint' },
      {
        $set: {
          reporter: student._id,
          category: 'dirty-washroom',
          description: 'The washroom needs attention and soap supplies should be restocked.',
          resolutionDueAt: complaintDueAt,
        },
        $setOnInsert: {
          seedKey: 'demo-open-washroom-complaint',
          title: 'Washroom supplies need restocking',
          resource: resourceIds.get('demo-washroom-a'),
          status: 'open',
          updates: [{ actor: student._id, kind: 'submitted', message: 'Complaint submitted for campus hygiene follow-up.', status: 'open' }],
        },
      },
      { upsert: true, runValidators: true },
    )
    await Complaint.updateOne(
      { seedKey: 'demo-in-progress-classroom-complaint' },
      {
        $set: {
          reporter: faculty._id,
          assignedSupervisor: supervisor._id,
          responsibleTeam: 'Academic Block facilities team',
          category: 'unclean-classroom',
          description: 'The classroom floor needs attention before the next teaching session.',
          resolutionDueAt: complaintDueAt,
        },
        $setOnInsert: {
          seedKey: 'demo-in-progress-classroom-complaint',
          title: 'Classroom floor needs attention',
          resource: resourceIds.get('demo-classroom-101'),
          status: 'in-progress',
          updates: [
            { actor: faculty._id, kind: 'submitted', message: 'Complaint submitted for campus hygiene follow-up.', status: 'open' },
            { actor: supervisor._id, kind: 'assigned', message: 'Assigned to SCET Supervisor · Academic Block facilities team.', status: 'assigned' },
            { actor: supervisor._id, kind: 'status', message: 'Work has started on this complaint.', status: 'in-progress' },
          ],
        },
      },
      { upsert: true, runValidators: true },
    )
    await Complaint.updateOne(
      {
        seedKey: 'demo-open-washroom-complaint',
        $or: [{ updates: { $exists: false } }, { updates: { $size: 0 } }],
      },
      {
        $set: {
          updates: [{ actor: student._id, kind: 'submitted', message: 'Complaint submitted for campus hygiene follow-up.', status: 'open' }],
        },
      },
      { runValidators: true },
    )
    await Complaint.updateOne(
      {
        seedKey: 'demo-in-progress-classroom-complaint',
        $or: [{ updates: { $exists: false } }, { updates: { $size: 0 } }],
      },
      {
        $set: {
          updates: [
            { actor: faculty._id, kind: 'submitted', message: 'Complaint submitted for campus hygiene follow-up.', status: 'open' },
            { actor: supervisor._id, kind: 'assigned', message: 'Assigned to SCET Supervisor · Academic Block facilities team.', status: 'assigned' },
            { actor: supervisor._id, kind: 'status', message: 'Work has started on this complaint.', status: 'in-progress' },
          ],
        },
      },
      { runValidators: true },
    )
    await AdminActivity.updateOne(
      { seedKey: 'demo-campus-seeded-activity' },
      {
        $setOnInsert: {
          seedKey: 'demo-campus-seeded-activity',
          actor: supervisor._id || admin._id,
          action: 'demo-campus-ready',
          description: 'Development campus locations and hygiene history are ready.',
          targetType: 'resource',
          targetId: resourceIds.get('demo-academic-building'),
        },
      },
      { upsert: true, runValidators: true },
    )

    const auditSeeds = []
    const seededTaskKeys = [
      ...demoTasks.map(({ daysAgo }) => `demo-completed-cleaning-${daysAgo}`),
      'demo-pending-cleaning-today',
      'demo-overdue-cleaning',
      'demo-upcoming-cleaning',
    ]
    const seededTasks = await CleaningTask.find({ seedKey: { $in: seededTaskKeys } }).select('_id seedKey resource assignedContractor assignedWorker createdAt')
    for (const task of seededTasks) {
      auditSeeds.push({
        seedKey: `demo-audit-${task.seedKey}-created`,
        action: 'task-created',
        actorRole: 'system',
        resource: task.resource,
        task: task._id,
        occurredAt: task.createdAt,
        details: { message: 'Created from the development campus schedule.' },
      })
      if (task.assignedContractor) auditSeeds.push({
        seedKey: `demo-audit-${task.seedKey}-contractor-assigned`,
        action: 'task-contractor-assigned',
        actor: admin._id,
        actorRole: 'admin',
        resource: task.resource,
        task: task._id,
        occurredAt: new Date(task.createdAt.getTime() + 1),
        details: { message: 'Assigned to the seeded campus contractor.' },
      })
      if (task.assignedWorker) auditSeeds.push({
        seedKey: `demo-audit-${task.seedKey}-worker-assigned`,
        action: 'task-worker-assigned',
        actor: contractor._id,
        actorRole: 'contractor',
        resource: task.resource,
        task: task._id,
        occurredAt: new Date(task.createdAt.getTime() + 2),
        details: { message: 'Assigned to the seeded campus worker.' },
      })
    }

    const seededComplaints = await Complaint.find({
      seedKey: { $in: ['demo-open-washroom-complaint', 'demo-in-progress-classroom-complaint'] },
    }).select('_id seedKey resource reporter assignedSupervisor status createdAt')
    for (const complaint of seededComplaints) {
      auditSeeds.push({
        seedKey: `demo-audit-${complaint.seedKey}-submitted`,
        action: 'complaint-submitted',
        actor: complaint.reporter,
        actorRole: complaint.seedKey === 'demo-open-washroom-complaint' ? 'student' : 'faculty',
        resource: complaint.resource,
        complaint: complaint._id,
        occurredAt: complaint.createdAt,
        details: { message: 'Submitted as a seeded demonstration complaint.' },
      })
      if (complaint.assignedSupervisor) auditSeeds.push({
        seedKey: `demo-audit-${complaint.seedKey}-assigned`,
        action: 'complaint-assigned',
        actor: supervisor._id,
        actorRole: 'supervisor',
        resource: complaint.resource,
        complaint: complaint._id,
        occurredAt: new Date(complaint.createdAt.getTime() + 1),
        details: { message: 'Assigned to the seeded campus supervisor.' },
      })
      if (complaint.status === 'in-progress') auditSeeds.push({
        seedKey: `demo-audit-${complaint.seedKey}-progress`,
        action: 'complaint-progress',
        actor: supervisor._id,
        actorRole: 'supervisor',
        resource: complaint.resource,
        complaint: complaint._id,
        occurredAt: new Date(complaint.createdAt.getTime() + 2),
        details: { message: 'Work has started on the seeded complaint.' },
      })
    }
    for (const event of auditSeeds) {
      await AuditEvent.updateOne(
        { seedKey: event.seedKey },
        { $setOnInsert: event },
        { upsert: true, runValidators: true },
      )
    }

    console.log(`Seeded ${accounts.length} development accounts and ${resourceSeeds.length} demonstration campus locations. Shared password: ${demoPassword}`)
    await User.db.close()
  } catch (error) {
    console.error('Unable to seed development accounts:', error.message)
    process.exitCode = 1
    await User.db.close().catch(() => {})
  }
}
