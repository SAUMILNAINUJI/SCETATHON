import 'dotenv/config'
import assert from 'node:assert/strict'
import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
import { unlink } from 'node:fs/promises'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { createApp } from '../src/app.js'
import { connectDatabase } from '../src/config/database.js'
import AdminActivity from '../src/models/AdminActivity.js'
import AuditEvent from '../src/models/AuditEvent.js'
import CampusResource from '../src/models/CampusResource.js'
import CleaningRecord from '../src/models/CleaningRecord.js'
import CleaningSchedule from '../src/models/CleaningSchedule.js'
import CleaningTask from '../src/models/CleaningTask.js'
import Complaint, { COMPLAINT_CATEGORIES } from '../src/models/Complaint.js'
import ComplaintNotification from '../src/models/ComplaintNotification.js'
import ComplaintPolicy from '../src/models/ComplaintPolicy.js'
import TaskNotification from '../src/models/TaskNotification.js'
import TaskSubmission from '../src/models/TaskSubmission.js'
import StaffImport from '../src/models/StaffImport.js'
import User from '../src/models/User.js'
import { complaintUploadsDirectory } from '../src/utils/complaintUploads.js'
import { cleaningUploadsDirectory } from '../src/utils/cleaningUploads.js'
import { AUTH_COOKIE_NAME, cookieOptions } from '../src/utils/auth.js'
import { escalateOverdueComplaints } from '../src/services/complaintWorkflow.js'

const origin = 'http://localhost:5173'
const emailSuffix = `${process.pid}-${Date.now()}`
const adminEmail = `admin-${emailSuffix}@auth-test.invalid`
const workerEmail = `worker-${emailSuffix}@auth-test.invalid`
const contractorEmail = `contractor-${emailSuffix}@auth-test.invalid`
const studentEmail = `student-${emailSuffix}@auth-test.invalid`
const facultyEmail = `faculty-${emailSuffix}@auth-test.invalid`
const rateLimitLoginEmail = `rate-limit-login-${emailSuffix}@auth-test.invalid`
const importedStaffEmail = `json-import-${emailSuffix}@auth-test.invalid`
const unassignedSupervisorEmail = `unassigned-supervisor-${emailSuffix}@auth-test.invalid`
const demoPassword = 'TestCampusPassword@2026'
const testEmails = [adminEmail, workerEmail, contractorEmail, studentEmail, facultyEmail, rateLimitLoginEmail, importedStaffEmail, unassignedSupervisorEmail, `managed-worker-${emailSuffix}@auth-test.invalid`, `managed-worker-two-${emailSuffix}@auth-test.invalid`, `managed-contractor-${emailSuffix}@auth-test.invalid`, `managed-contractor-two-${emailSuffix}@auth-test.invalid`, `managed-supervisor-${emailSuffix}@auth-test.invalid`]
const importFileName = `phase9-import-${emailSuffix}.json`
const staffImportHistoryIds = []
const resourceIds = []
let server
let apiBase
let database
let studentSessionCookie
let originalComplaintPolicy

async function request(path, { method = 'GET', body, formData, cookie } = {}) {
  const multipart = formData instanceof FormData
  const response = await fetch(`${apiBase}${path}`, {
    method,
    headers: {
      Origin: origin,
      ...(body === undefined && !multipart ? {} : multipart ? {} : { 'Content-Type': 'application/json' }),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    ...(multipart ? { body: formData } : body === undefined ? {} : { body: JSON.stringify(body) }),
  })

  return {
    status: response.status,
    data: await response.json(),
    cookies: response.headers.getSetCookie(),
  }
}

async function requestRaw(path, cookie) {
  return fetch(`${apiBase}${path}`, {
    headers: { Origin: origin, ...(cookie ? { Cookie: cookie } : {}) },
  })
}

function sessionCookie(response) {
  const header = response.cookies.find((cookie) => cookie.startsWith('iswachh_session='))
  assert.ok(header, 'successful sign-in sets the session cookie')
  assert.match(header, /HttpOnly/i)
  assert.match(header, /SameSite=Lax/i)
  return header.split(';')[0]
}

async function createSessionCookie(userId) {
  const user = await User.findById(userId).select('+authVersion')
  const token = jwt.sign(
    { sub: user._id.toString(), authVersion: user.authVersion },
    process.env.JWT_SECRET,
    { expiresIn: '1h' },
  )
  return `${AUTH_COOKIE_NAME}=${token}`
}

function cleaningEvidenceForm({ checklist = {
  floorsCleaned: true,
  surfacesSanitized: true,
  wasteDisposed: true,
  suppliesChecked: true,
}, imageBytes = [0xff, 0xd8, 0xff, 0xd9], includeBefore = true, includeAfter = true } = {}) {
  const formData = new FormData()
  formData.append('checklist', JSON.stringify(checklist))
  formData.append('hygieneScore', '88')
  formData.append('remarks', 'Cleaning completed; supplies checked.')
  const image = new Blob([new Uint8Array(imageBytes)], { type: 'image/jpeg' })
  if (includeBefore) formData.append('beforePhotos', image, 'before.jpg')
  if (includeAfter) formData.append('afterPhotos', image, 'after.jpg')
  return formData
}

before(async () => {
  process.env.NODE_ENV = 'test'
  process.env.JWT_SECRET = 'dedicated-test-secret-with-at-least-32-characters'
  process.env.DEMO_RESET_ENABLED = 'true'
  process.env.CLIENT_ORIGIN = origin
  database = await connectDatabase(
    process.env.AUTH_TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/i-swachh-scet-auth-test',
  )
  originalComplaintPolicy = await ComplaintPolicy.findOne({ key: 'default' }).lean()

  const passwordHash = await bcrypt.hash(demoPassword, 4)
  await User.create([
    { fullName: 'Test Administrator', email: adminEmail, passwordHash, role: 'admin', status: 'active' },
    { fullName: 'Test Student', email: studentEmail, passwordHash, role: 'student', status: 'active' },
    { fullName: 'Test Faculty', email: facultyEmail, passwordHash, role: 'faculty', status: 'active' },
    { fullName: 'Rate Limit Test User', email: rateLimitLoginEmail, passwordHash, role: 'student', status: 'active' },
  ])

  server = createApp({ clientOrigin: origin }).listen(0, '127.0.0.1')
  await new Promise((resolve, reject) => {
    server.once('listening', resolve)
    server.once('error', reject)
  })
  apiBase = `http://127.0.0.1:${server.address().port}/api`
})

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve())
    })
  }
  if (database) {
    const tasks = await CleaningTask.find({ resource: { $in: resourceIds } }).select('_id')
    const taskIds = tasks.map((task) => task._id)
    const submissions = await TaskSubmission.find({ task: { $in: taskIds } }).select('beforePhotos afterPhotos')
    const uploadFiles = submissions.flatMap((submission) => [...submission.beforePhotos, ...submission.afterPhotos])
    await TaskSubmission.deleteMany({ task: { $in: taskIds } })
    await Promise.all(uploadFiles.map(async (photo) => {
      try {
        await unlink(path.join(cleaningUploadsDirectory, photo.filename))
      } catch (error) {
        if (error.code !== 'ENOENT') throw error
      }
    }))
    await TaskNotification.deleteMany({ task: { $in: taskIds } })
    await AuditEvent.deleteMany({ resource: { $in: resourceIds } })
    await CleaningRecord.deleteMany({ task: { $in: taskIds } })
    await CleaningTask.deleteMany({ _id: { $in: taskIds } })
    await CleaningSchedule.deleteMany({ resource: { $in: resourceIds } })
    const complaints = await Complaint.find({ resource: { $in: resourceIds } }).select('_id photos')
    const complaintIds = complaints.map((complaint) => complaint._id)
    const complaintPhotos = complaints.flatMap((complaint) => complaint.photos)
    await ComplaintNotification.deleteMany({ complaint: { $in: complaintIds } })
    await Promise.all(complaintPhotos.map(async (photo) => {
      try {
        await unlink(path.join(complaintUploadsDirectory, photo.filename))
      } catch (error) {
        if (error.code !== 'ENOENT') throw error
      }
    }))
    await Complaint.deleteMany({ _id: { $in: complaintIds } })
    await CampusResource.deleteMany({ _id: { $in: resourceIds } })
    const testAdmin = await User.findOne({ email: adminEmail }).select('_id')
    if (testAdmin) await AdminActivity.deleteMany({ actor: testAdmin._id, action: 'staff-imported' })
    await StaffImport.deleteMany({ _id: { $in: staffImportHistoryIds } })
    await User.deleteMany({ email: { $in: testEmails } })
    if (originalComplaintPolicy) {
      await ComplaintPolicy.updateOne(
        { key: 'default' },
        { $set: { resolutionHours: originalComplaintPolicy.resolutionHours, escalationAfterHours: originalComplaintPolicy.escalationAfterHours } },
      )
    } else {
      await ComplaintPolicy.deleteOne({ key: 'default' })
    }
    await database.close()
  }
})

test('role signup, approval, authorization, reset tokens, and session revocation', async () => {
  const missingOrigin = await fetch(`${apiBase}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fullName: 'Missing Origin', email: `missing-origin-${emailSuffix}@auth-test.invalid`, password: demoPassword, role: 'student' }),
  })
  assert.equal(missingOrigin.status, 403)
  const foreignOrigin = await fetch(`${apiBase}/auth/register`, {
    method: 'POST',
    headers: { Origin: 'https://other.invalid', 'Content-Type': 'application/json' },
    body: JSON.stringify({ fullName: 'Foreign Origin', email: `foreign-origin-${emailSuffix}@auth-test.invalid`, password: demoPassword, role: 'student' }),
  })
  assert.equal(foreignOrigin.status, 403)
  const health = await requestRaw('/health')
  assert.equal(health.status, 200)
  assert.equal(health.headers.get('access-control-allow-origin'), origin)
  assert.equal(health.headers.get('access-control-allow-credentials'), 'true')
  assert.equal(health.headers.get('x-content-type-options'), 'nosniff')
  assert.equal(health.headers.get('x-frame-options'), 'SAMEORIGIN')
  assert.equal((await requestRaw('/auth/me', `${AUTH_COOKIE_NAME}=not-a-valid-token`)).status, 401)
  const previousNodeEnv = process.env.NODE_ENV
  const previousCookieSecure = process.env.COOKIE_SECURE
  try {
    process.env.NODE_ENV = 'production'
    assert.equal(cookieOptions().secure, true)
    process.env.NODE_ENV = 'test'
    process.env.COOKIE_SECURE = 'true'
    assert.equal(cookieOptions().secure, true)
  } finally {
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = previousNodeEnv
    if (previousCookieSecure === undefined) delete process.env.COOKIE_SECURE
    else process.env.COOKIE_SECURE = previousCookieSecure
  }

  const forgedAdmin = await request('/auth/register', {
    method: 'POST',
    body: { fullName: 'Forged Administrator', email: adminEmail, password: demoPassword, role: 'admin' },
  })
  assert.equal(forgedAdmin.status, 400)

  const pendingSignup = await request('/auth/register', {
    method: 'POST',
    body: { fullName: 'Test Worker', email: workerEmail, password: demoPassword, role: 'worker' },
  })
  assert.equal(pendingSignup.status, 202)
  assert.equal(pendingSignup.data.user.status, 'pending')
  const registeredWorker = await User.findOne({ email: workerEmail }).select('+passwordHash')
  assert.notEqual(registeredWorker.passwordHash, demoPassword)
  assert.equal(await bcrypt.compare(demoPassword, registeredWorker.passwordHash), true)

  const pendingLogin = await request('/auth/login', {
    method: 'POST',
    body: { email: workerEmail, password: demoPassword },
  })
  assert.equal(pendingLogin.status, 403)

  const adminLogin = await request('/auth/login', {
    method: 'POST',
    body: { email: adminEmail, password: demoPassword },
  })
  assert.equal(adminLogin.status, 200)
  const adminCookie = sessionCookie(adminLogin)

  const accounts = await request('/admin/users', { cookie: adminCookie })
  const worker = accounts.data.users.find((account) => account.email === workerEmail)
  assert.ok(worker)
  assert.equal((await request(`/admin/users/${worker.id}/approval/approve`, {
    method: 'PATCH',
    cookie: adminCookie,
  })).status, 200)

  assert.equal((await request('/auth/register', {
    method: 'POST',
    body: { fullName: 'Test Contractor', email: contractorEmail, password: demoPassword, role: 'contractor' },
  })).status, 202)
  const contractor = (await request('/admin/users', { cookie: adminCookie })).data.users.find((account) => account.email === contractorEmail)
  assert.equal((await request(`/admin/users/${contractor.id}/approval/reject`, {
    method: 'PATCH',
    cookie: adminCookie,
  })).status, 200)
  assert.equal((await request('/auth/login', {
    method: 'POST',
    body: { email: contractorEmail, password: demoPassword },
  })).status, 403)

  const workerLogin = await request('/auth/login', {
    method: 'POST',
    body: { email: workerEmail, password: demoPassword },
  })
  assert.equal(workerLogin.status, 200)
  const workerCookie = sessionCookie(workerLogin)
  assert.equal((await request('/workspaces/worker', { cookie: workerCookie })).status, 200)
  assert.equal((await request('/workspaces/admin', { cookie: workerCookie })).status, 403)
  assert.equal((await request('/admin/users', { cookie: workerCookie })).status, 403)

  const resetRequest = await request('/auth/forgot-password', {
    method: 'POST',
    body: { email: studentEmail },
  })
  assert.equal(resetRequest.status, 200)
  assert.equal(resetRequest.data.demoOnly, true)
  const resetBody = { email: studentEmail, token: resetRequest.data.demoResetToken, newPassword: 'ResetCampusPassword@2026' }
  assert.equal((await request('/auth/reset-password', { method: 'POST', body: resetBody })).status, 200)
  assert.equal((await request('/auth/reset-password', { method: 'POST', body: resetBody })).status, 400)
  const studentLogin = await request('/auth/login', {
    method: 'POST',
    body: { email: studentEmail, password: 'ResetCampusPassword@2026' },
  })
  assert.equal(studentLogin.status, 200)
  studentSessionCookie = sessionCookie(studentLogin)
  assert.equal((await request('/tasks', { cookie: studentSessionCookie })).status, 403)

  assert.equal((await request(`/admin/users/${worker.id}/status`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { status: 'suspended' },
  })).status, 200)
  assert.equal((await request('/auth/me', { cookie: workerCookie })).status, 401)

  assert.equal((await request('/auth/logout', { method: 'POST', cookie: adminCookie })).status, 200)
  assert.equal((await request('/auth/me', { cookie: adminCookie })).status, 401)
})

test('admin manages resource hierarchy, QR codes, staff assignments, performance, and dashboard data', async () => {
  const adminLogin = await request('/auth/login', {
    method: 'POST',
    body: { email: adminEmail, password: demoPassword },
  })
  const adminCookie = sessionCookie(adminLogin)
  const createResource = async (body) => {
    const response = await request('/admin/resources', { method: 'POST', cookie: adminCookie, body })
    if (response.status === 201) resourceIds.push(response.data.resource._id)
    return response
  }

  const buildingResponse = await createResource({ name: 'Test Building', type: 'building' })
  assert.equal(buildingResponse.status, 201)
  const building = buildingResponse.data.resource
  assert.match(building.resourceId, /^SCET-BLD-/)

  assert.equal((await createResource({ name: 'Invalid Child', type: 'classroom', parentId: building._id })).status, 400)
  const blockResponse = await createResource({ name: 'Test Block', type: 'block', parentId: building._id })
  assert.equal(blockResponse.status, 201)
  const floorResponse = await createResource({ name: 'Test Floor', type: 'floor', parentId: blockResponse.data.resource._id })
  assert.equal(floorResponse.status, 201)
  const classroomResponse = await createResource({ name: 'Test Classroom', type: 'classroom', parentId: floorResponse.data.resource._id, usageScore: 95 })
  assert.equal(classroomResponse.status, 201)
  const classroom = classroomResponse.data.resource
  assert.equal(classroom.usageScore, 95)
  const facilityResponse = await createResource({ name: 'Test Facility', type: 'facility', parentId: floorResponse.data.resource._id })
  assert.equal(facilityResponse.status, 201)

  const qr = await request(`/admin/resources/${classroom._id}/qr`, { cookie: adminCookie })
  assert.equal(qr.status, 200)
  assert.equal(qr.data.qrValue, `${origin}/r/${classroom.resourceId}`)
  assert.match(qr.data.qrDataUrl, /^data:image\/png;base64,/)

  const updated = await request(`/admin/resources/${classroom._id}`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { name: 'Updated Test Classroom', cleaningFrequency: 'custom', customFrequencyDays: 12, parentId: floorResponse.data.resource._id },
  })
  assert.equal(updated.status, 200)
  assert.equal(updated.data.resource.customFrequencyDays, 12)

  const guardedDelete = await request(`/admin/resources/${building._id}`, { method: 'DELETE', cookie: adminCookie })
  assert.equal(guardedDelete.status, 409)

  const contractorCreate = await request('/admin/staff', {
    method: 'POST',
    cookie: adminCookie,
    body: {
      fullName: 'Managed Test Contractor',
      email: `managed-contractor-${emailSuffix}@auth-test.invalid`,
      role: 'contractor',
      password: 'ManagedPassword@2026',
      assignedAreas: [floorResponse.data.resource._id],
    },
  })
  assert.equal(contractorCreate.status, 201)
  assert.equal(contractorCreate.data.staff.assignedAreas[0].id, floorResponse.data.resource._id)

  const workerCreate = await request('/admin/staff', {
    method: 'POST',
    cookie: adminCookie,
    body: {
      fullName: 'Managed Test Worker',
      email: `managed-worker-${emailSuffix}@auth-test.invalid`,
      role: 'worker',
      password: 'ManagedPassword@2026',
      contractorId: contractorCreate.data.staff.id,
      employeeId: `TEST-${emailSuffix}`,
    },
  })
  assert.equal(workerCreate.status, 201)
  assert.equal(workerCreate.data.staff.contractor.id, contractorCreate.data.staff.id)
  const secondWorkerCreate = await request('/admin/staff', {
    method: 'POST',
    cookie: adminCookie,
    body: {
      fullName: 'Second Managed Worker',
      email: `managed-worker-two-${emailSuffix}@auth-test.invalid`,
      role: 'worker',
      password: 'ManagedPassword@2026',
      contractorId: contractorCreate.data.staff.id,
    },
  })
  assert.equal(secondWorkerCreate.status, 201)
  const supervisorCreate = await request('/admin/staff', {
    method: 'POST',
    cookie: adminCookie,
    body: {
      fullName: 'Managed Test Supervisor',
      email: `managed-supervisor-${emailSuffix}@auth-test.invalid`,
      role: 'supervisor',
      password: 'ManagedPassword@2026',
      assignedAreas: [floorResponse.data.resource._id],
    },
  })
  assert.equal(supervisorCreate.status, 201)
  const secondContractorCreate = await request('/admin/staff', {
    method: 'POST',
    cookie: adminCookie,
    body: {
      fullName: 'Second Managed Contractor',
      email: `managed-contractor-two-${emailSuffix}@auth-test.invalid`,
      role: 'contractor',
      password: 'ManagedPassword@2026',
      assignedAreas: [floorResponse.data.resource._id],
    },
  })
  assert.equal(secondContractorCreate.status, 201)

  const testReporter = await User.findOne({ email: studentEmail }).select('_id')
  await Complaint.create([
    {
      title: 'First test-area complaint',
      category: 'unclean-classroom',
      description: 'The classroom floor has visible dust and needs mopping.',
      reporter: testReporter._id,
      resource: classroom._id,
      status: 'open',
      resolutionDueAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    },
    {
      title: 'Repeated test-area complaint',
      category: 'unclean-classroom',
      description: 'The classroom floor is dusty and needs cleaning again.',
      reporter: testReporter._id,
      resource: classroom._id,
      status: 'in-progress',
      resolutionDueAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    },
  ])

  const firstScheduleAt = new Date()
  firstScheduleAt.setUTCDate(firstScheduleAt.getUTCDate() - 1)
  firstScheduleAt.setUTCHours(1, 0, 0, 0)
  const configureSchedule = (resourceId, cleaningFrequency, daysOfWeek = [], customFrequencyDays) => request('/admin/schedules', {
    method: 'PUT',
    cookie: adminCookie,
    body: {
      resourceId,
      cleaningFrequency,
      customFrequencyDays,
      startAt: firstScheduleAt.toISOString(),
      daysOfWeek,
      contractorId: contractorCreate.data.staff.id,
      enabled: true,
    },
  })
  const scheduleResponses = await Promise.all([
    configureSchedule(classroom._id, 'daily'),
    configureSchedule(floorResponse.data.resource._id, 'weekly', [firstScheduleAt.getUTCDay()]),
    configureSchedule(facilityResponse.data.resource._id, 'custom', [], 2),
  ])
  for (const scheduleResponse of scheduleResponses) {
    assert.equal(scheduleResponse.status, 200)
  }
  assert.equal(scheduleResponses[0].data.schedule.resource._id, classroom._id)

  const firstGeneration = await request('/admin/schedules/generate', { method: 'POST', cookie: adminCookie })
  assert.equal(firstGeneration.status, 200)
  assert.ok(firstGeneration.data.result.generated >= 10)
  const repeatedGeneration = await request('/admin/schedules/generate', { method: 'POST', cookie: adminCookie })
  assert.equal(repeatedGeneration.status, 200)
  assert.equal(repeatedGeneration.data.result.generated, 0)
  const generatedTasks = await request('/tasks?limit=100', { cookie: adminCookie })
  const taskCountByResource = new Map()
  for (const task of generatedTasks.data.tasks) {
    const resourceId = task.resource._id
    taskCountByResource.set(resourceId, (taskCountByResource.get(resourceId) || 0) + 1)
  }
  assert.ok(taskCountByResource.get(classroom._id) >= 7)
  assert.ok(taskCountByResource.get(floorResponse.data.resource._id) >= 1)
  assert.ok(taskCountByResource.get(facilityResponse.data.resource._id) >= 3)
  const delayedHighPriorityTask = generatedTasks.data.tasks.find((task) => task.resource._id === classroom._id && task.status === 'pending')
  assert.ok(delayedHighPriorityTask.priorityFactors.usage > 0)
  assert.ok(delayedHighPriorityTask.priorityFactors.complaints > 0)
  assert.ok(delayedHighPriorityTask.priorityFactors.delay > 0)
  const taskForSecondContractor = generatedTasks.data.tasks.find((task) => task.status === 'scheduled')
  assert.ok(taskForSecondContractor)
  const contractorReassignment = await request(`/admin/tasks/${taskForSecondContractor.id}/contractor`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { contractorId: secondContractorCreate.data.staff.id },
  })
  assert.equal(contractorReassignment.status, 200)
  assert.equal(contractorReassignment.data.task.assignedContractor._id, secondContractorCreate.data.staff.id)

  const contractorLogin = await request('/auth/login', {
    method: 'POST',
    body: {
      email: `managed-contractor-${emailSuffix}@auth-test.invalid`,
      password: 'ManagedPassword@2026',
    },
  })
  const contractorCookie = sessionCookie(contractorLogin)
  assert.equal((await request('/admin/schedules', { cookie: contractorCookie })).status, 403)
  const secondContractorLogin = await request('/auth/login', {
    method: 'POST',
    body: {
      email: `managed-contractor-two-${emailSuffix}@auth-test.invalid`,
      password: 'ManagedPassword@2026',
    },
  })
  const secondContractorCookie = sessionCookie(secondContractorLogin)
  const contractorScopedTasks = await request('/tasks', { cookie: secondContractorCookie })
  assert.equal(contractorScopedTasks.status, 200)
  assert.ok(contractorScopedTasks.data.tasks.some((task) => task.id === taskForSecondContractor.id))
  const secondContractorNotifications = await request('/tasks/notifications', { cookie: secondContractorCookie })
  assert.ok(secondContractorNotifications.data.unreadCount >= 1)
  const assignedTasks = await request('/tasks?status=pending', { cookie: contractorCookie })
  assert.equal(assignedTasks.status, 200)
  assert.ok(assignedTasks.data.tasks.length >= 1)
  assert.ok(assignedTasks.data.tasks.every((task) => task.assignedContractor._id === contractorCreate.data.staff.id))

  const workerLoginForTasks = await request('/auth/login', {
    method: 'POST',
    body: {
      email: `managed-worker-${emailSuffix}@auth-test.invalid`,
      password: 'ManagedPassword@2026',
    },
  })
  const taskWorkerCookie = sessionCookie(workerLoginForTasks)
  const secondTaskWorkerCookie = await createSessionCookie(secondWorkerCreate.data.staff.id)
  const taskToAssign = assignedTasks.data.tasks[0]
  assert.equal((await request(`/tasks/${taskToAssign.id}/assign-worker`, {
    method: 'PATCH',
    cookie: contractorCookie,
    body: { workerId: workerCreate.data.staff.id },
  })).status, 200)

  const workerNotifications = await request('/tasks/notifications', { cookie: taskWorkerCookie })
  assert.equal(workerNotifications.status, 200)
  assert.equal(workerNotifications.data.unreadCount, 1)
  assert.equal((await request(`/tasks/notifications/${workerNotifications.data.notifications[0]._id}/read`, {
    method: 'PATCH',
    cookie: taskWorkerCookie,
  })).status, 200)

  const workerTasks = await request('/tasks', { cookie: taskWorkerCookie })
  assert.equal(workerTasks.status, 200)
  assert.equal(workerTasks.data.tasks.length, 1)
  assert.equal((await request(`/tasks/${taskToAssign.id}/start`, {
    method: 'POST',
    cookie: taskWorkerCookie,
  })).status, 409)
  assert.equal((await request(`/tasks/${taskToAssign.id}/verify-resource`, {
    method: 'POST',
    cookie: secondTaskWorkerCookie,
    body: { qrValue: `ISWACHH:${taskToAssign.resource.resourceId}` },
  })).status, 404)
  assert.equal((await request(`/tasks/${taskToAssign.id}/verify-resource`, {
    method: 'POST',
    cookie: taskWorkerCookie,
    body: { qrValue: 'ISWACHH:SCET-WRONG-RESOURCE' },
  })).status, 400)
  assert.equal((await request(`/tasks/${taskToAssign.id}/verify-resource`, {
    method: 'POST',
    cookie: taskWorkerCookie,
    body: { qrValue: `ISWACHH:${taskToAssign.resource.resourceId}` },
  })).status, 200)
  assert.equal((await request(`/tasks/${taskToAssign.id}/start`, {
    method: 'POST',
    cookie: taskWorkerCookie,
  })).data.task.status, 'in-progress')
  assert.equal((await request(`/tasks/${taskToAssign.id}/submit`, {
    method: 'POST',
    cookie: taskWorkerCookie,
    formData: cleaningEvidenceForm({ checklist: { floorsCleaned: false } }),
  })).status, 400)
  assert.equal((await request(`/tasks/${taskToAssign.id}/submit`, {
    method: 'POST',
    cookie: taskWorkerCookie,
    formData: cleaningEvidenceForm({ imageBytes: [1, 2, 3, 4] }),
  })).status, 400)
  assert.equal((await request(`/tasks/${taskToAssign.id}/submit`, {
    method: 'POST',
    cookie: secondTaskWorkerCookie,
    formData: cleaningEvidenceForm(),
  })).status, 404)
  assert.equal((await request(`/tasks/${taskToAssign.id}/complete`, {
    method: 'PATCH',
    cookie: taskWorkerCookie,
    body: { hygieneScore: 88 },
  })).status, 409)

  const firstSubmission = await request(`/tasks/${taskToAssign.id}/submit`, {
    method: 'POST',
    cookie: taskWorkerCookie,
    formData: cleaningEvidenceForm(),
  })
  assert.equal(firstSubmission.status, 201)
  assert.equal(firstSubmission.data.task.status, 'pending-verification')
  assert.equal(firstSubmission.data.submission.attempt, 1)
  assert.equal(firstSubmission.data.submission.qrResourceId, taskToAssign.resource.resourceId)
  assert.ok(firstSubmission.data.submission.resourceVerifiedAt)
  assert.ok(firstSubmission.data.submission.beforePhotos[0].path.includes('/tasks/submissions/'))
  const contractorDashboard = await request('/tasks/dashboard', { cookie: contractorCookie })
  assert.equal(contractorDashboard.status, 200)
  assert.equal(contractorDashboard.data.dashboard.summary.pendingVerification, 1)
  assert.equal(contractorDashboard.data.dashboard.summary.totalWorkers, 2)
  const contractorReviewList = await request('/tasks?status=pending-verification', { cookie: contractorCookie })
  assert.equal(contractorReviewList.data.tasks[0].latestSubmission._id, firstSubmission.data.submission._id)

  const photo = firstSubmission.data.submission.beforePhotos[0]
  const authorizedPhoto = await fetch(`${apiBase}${photo.path}`, {
    headers: { Origin: origin, Cookie: contractorCookie },
  })
  assert.equal(authorizedPhoto.status, 200)
  assert.match(authorizedPhoto.headers.get('content-type'), /image\/jpeg/)
  const publicPhoto = await fetch(`${apiBase.replace(/\/api$/, '')}/uploads/cleaning/${photo.filename}`)
  assert.equal(publicPhoto.status, 404)
  const unauthorizedPhoto = await fetch(`${apiBase}${photo.path}`, {
    headers: { Origin: origin, Cookie: secondTaskWorkerCookie },
  })
  assert.equal(unauthorizedPhoto.status, 404)

  assert.equal((await request(`/tasks/${taskToAssign.id}/verify`, {
    method: 'PATCH',
    cookie: contractorCookie,
  })).status, 403)
  const recleanRequest = await request(`/tasks/${taskToAssign.id}/reclean`, {
    method: 'PATCH',
    cookie: contractorCookie,
    body: { reason: 'Please sanitize the counter edges and attach new photos.' },
  })
  assert.equal(recleanRequest.status, 200)
  assert.equal(recleanRequest.data.task.status, 're-clean-required')
  assert.equal((await request(`/tasks/${taskToAssign.id}/verify-resource`, {
    method: 'POST',
    cookie: taskWorkerCookie,
    body: { qrValue: `ISWACHH:${taskToAssign.resource.resourceId}` },
  })).status, 200)
  assert.equal((await request(`/tasks/${taskToAssign.id}/start`, {
    method: 'POST',
    cookie: taskWorkerCookie,
  })).data.task.status, 'in-progress')
  const resubmission = await request(`/tasks/${taskToAssign.id}/submit`, {
    method: 'POST',
    cookie: taskWorkerCookie,
    formData: cleaningEvidenceForm(),
  })
  assert.equal(resubmission.status, 201)
  assert.equal(resubmission.data.submission.attempt, 2)

  const supervisorLogin = await request('/auth/login', {
    method: 'POST',
    body: {
      email: `managed-supervisor-${emailSuffix}@auth-test.invalid`,
      password: 'ManagedPassword@2026',
    },
  })
  const supervisorCookie = sessionCookie(supervisorLogin)
  const supervisorTasks = await request('/tasks', { cookie: supervisorCookie })
  assert.equal(supervisorTasks.status, 200)
  assert.equal(supervisorTasks.data.summary.total, generatedTasks.data.tasks.length)
  const supervisorDashboard = await request('/tasks/dashboard', { cookie: supervisorCookie })
  assert.equal(supervisorDashboard.status, 200)
  assert.equal(supervisorDashboard.data.dashboard.summary.pendingVerification, 1)
  assert.equal(supervisorDashboard.data.dashboard.assignedAreas[0].name, 'Test Floor')
  const supervisorAudit = await request(`/tasks/audit?taskId=${taskToAssign.id}`, { cookie: supervisorCookie })
  assert.equal(supervisorAudit.status, 200)
  assert.ok(supervisorAudit.data.events.some((event) => event.action === 'task-qr-scanned'))
  assert.ok(supervisorAudit.data.events.some((event) => event.action === 'task-photos-uploaded'))
  assert.ok(supervisorAudit.data.events.some((event) => event.action === 'task-submitted'))
  assert.equal((await request(`/tasks/audit?taskId=${taskToAssign.id}`, { cookie: taskWorkerCookie })).status, 403)
  const verified = await request(`/tasks/${taskToAssign.id}/verify`, {
    method: 'PATCH',
    cookie: supervisorCookie,
  })
  assert.equal(verified.status, 200)
  assert.equal(verified.data.task.status, 'completed')
  assert.equal((await request(`/tasks/${taskToAssign.id}/verify`, {
    method: 'PATCH',
    cookie: supervisorCookie,
  })).status, 404)

  const taskForRejection = generatedTasks.data.tasks.find((task) =>
    task.id !== taskForSecondContractor.id
      && task.status === 'scheduled'
      && task.assignedContractor?._id === contractorCreate.data.staff.id)
  assert.ok(taskForRejection)
  assert.equal((await request(`/tasks/${taskForRejection.id}/assign-worker`, {
    method: 'PATCH',
    cookie: contractorCookie,
    body: { workerId: secondWorkerCreate.data.staff.id },
  })).status, 200)
  assert.equal((await request(`/tasks/${taskForRejection.id}/verify-resource`, {
    method: 'POST',
    cookie: secondTaskWorkerCookie,
    body: { qrValue: `ISWACHH:${taskForRejection.resource.resourceId}` },
  })).status, 200)
  assert.equal((await request(`/tasks/${taskForRejection.id}/start`, {
    method: 'POST',
    cookie: secondTaskWorkerCookie,
  })).status, 200)
  const secondSubmission = await request(`/tasks/${taskForRejection.id}/submit`, {
    method: 'POST',
    cookie: secondTaskWorkerCookie,
    formData: cleaningEvidenceForm(),
  })
  assert.equal(secondSubmission.status, 201)
  const rejectedSubmission = await request(`/tasks/${taskForRejection.id}/verify`, {
    method: 'PATCH',
    cookie: supervisorCookie,
    body: { action: 'reject', reason: 'The fixture edges still need a careful scrub.' },
  })
  assert.equal(rejectedSubmission.status, 200)
  assert.equal(rejectedSubmission.data.submission.status, 'rejected')
  assert.equal(rejectedSubmission.data.submission.rejectionReason, 'The fixture edges still need a careful scrub.')
  const rejectedTasks = await request('/tasks?status=rejected', { cookie: supervisorCookie })
  assert.ok(rejectedTasks.data.tasks.some((task) => task.id === taskForRejection.id))
  const dashboardAfterRejection = await request('/tasks/dashboard', { cookie: supervisorCookie })
  assert.equal(dashboardAfterRejection.data.dashboard.summary.rejectedTasks, 1)
  const rejectedAudit = await request(`/tasks/audit?taskId=${taskForRejection.id}`, { cookie: supervisorCookie })
  assert.ok(rejectedAudit.data.events.some((event) => event.action === 'task-rejected'))
  assert.equal((await request(`/tasks/${taskForRejection.id}/verify`, {
    method: 'PATCH',
    cookie: supervisorCookie,
    body: { action: 'reject', reason: 'invalid' },
  })).status, 404)

  const workerDashboard = await request('/tasks/dashboard', { cookie: taskWorkerCookie })
  assert.equal(workerDashboard.status, 200)
  assert.equal(workerDashboard.data.dashboard.summary.completedCleaning, 1)
  assert.equal(workerDashboard.data.dashboard.recentHistory[0].status, 'verified')
  assert.equal((await request('/tasks', { cookie: studentSessionCookie })).status, 403)

  const updatedWorker = await request(`/admin/staff/${workerCreate.data.staff.id}`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: {
      fullName: 'Updated Managed Worker',
      email: `managed-worker-${emailSuffix}@auth-test.invalid`,
      employeeId: `TEST-${emailSuffix}`,
      phone: '+1 555 010 1234',
      contractorId: contractorCreate.data.staff.id,
    },
  })
  assert.equal(updatedWorker.status, 200)
  assert.equal(updatedWorker.data.staff.fullName, 'Updated Managed Worker')

  const staffList = await request(`/admin/staff?role=worker&search=${encodeURIComponent(`managed-worker-${emailSuffix}`)}`, { cookie: adminCookie })
  assert.equal(staffList.status, 200)
  assert.equal(staffList.data.pagination.total, 1)
  assert.equal(staffList.data.staff[0].id, workerCreate.data.staff.id)

  assert.equal((await request(`/admin/users/${workerCreate.data.staff.id}/status`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { status: 'suspended' },
  })).status, 200)
  assert.equal((await request(`/admin/users/${workerCreate.data.staff.id}/status`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { status: 'active' },
  })).status, 200)

  const performance = await request(`/admin/staff/${workerCreate.data.staff.id}/performance`, { cookie: adminCookie })
  assert.equal(performance.status, 200)
  assert.equal(performance.data.performance.completedTasks, 1)
  assert.equal(performance.data.performance.averageHygieneScore, 88)
  assert.equal(performance.data.performance.recordedCleanings, 1)

  const dashboard = await request('/admin/dashboard', { cookie: adminCookie })
  assert.equal(dashboard.status, 200)
  assert.ok(dashboard.data.metrics.totalResources >= 4)
  assert.equal(dashboard.data.cleaningPerformance.length, 7)
})

test('student and faculty complaints support QR submission, private evidence, tracking, duplicate linking, ratings, reopening, and escalation', async () => {
  const [admin, supervisor, faculty, contractor, worker, secondWorker, secondContractor] = await Promise.all([
    User.findOne({ email: adminEmail }).select('_id'),
    User.findOne({ email: `managed-supervisor-${emailSuffix}@auth-test.invalid` }).select('_id'),
    User.findOne({ email: facultyEmail }).select('_id'),
    User.findOne({ email: `managed-contractor-${emailSuffix}@auth-test.invalid` }).select('_id'),
    User.findOne({ email: `managed-worker-${emailSuffix}@auth-test.invalid` }).select('_id'),
    User.findOne({ email: `managed-worker-two-${emailSuffix}@auth-test.invalid` }).select('_id'),
    User.findOne({ email: `managed-contractor-two-${emailSuffix}@auth-test.invalid` }).select('_id'),
  ])
  const adminCookie = await createSessionCookie(admin._id)
  const supervisorCookie = await createSessionCookie(supervisor._id)
  const facultyCookie = await createSessionCookie(faculty._id)
  const contractorCookie = await createSessionCookie(contractor._id)
  const workerCookie = await createSessionCookie(worker._id)
  const unrelatedContractorCookie = await createSessionCookie(secondContractor._id)

  const createResource = async (body) => {
    const response = await request('/admin/resources', { method: 'POST', cookie: adminCookie, body })
    if (response.status === 201) resourceIds.push(response.data.resource._id)
    return response
  }
  const building = (await createResource({ name: 'Complaint Test Building', type: 'building' })).data.resource
  const block = (await createResource({ name: 'Complaint Test Block', type: 'block', parentId: building._id })).data.resource
  const floor = (await createResource({ name: 'Complaint Test Floor', type: 'floor', parentId: block._id })).data.resource
  const classroom = (await createResource({ name: 'Complaint Test Classroom', type: 'classroom', parentId: floor._id })).data.resource
  await User.updateOne({ _id: supervisor._id }, { $addToSet: { assignedAreas: floor._id } })
  await Promise.all([
    User.updateOne({ _id: contractor._id }, { $addToSet: { assignedAreas: floor._id } }),
    User.updateOne({ _id: secondContractor._id }, { $addToSet: { assignedAreas: floor._id } }),
  ])
  assert.ok(classroom?._id)

  const qrValue = `ISWACHH:${classroom.resourceId}`
  const qrUrl = `${origin}/r/${classroom.resourceId}`
  const resolvedQr = await request(`/complaints/resources/resolve?qrValue=${encodeURIComponent(qrUrl)}`, { cookie: studentSessionCookie })
  assert.equal(resolvedQr.status, 200)
  assert.equal(resolvedQr.data.resource._id, classroom._id)
  assert.equal(resolvedQr.data.resource.location.building, 'Complaint Test Building')
  assert.equal(resolvedQr.data.resource.location.block, 'Complaint Test Block')
  assert.equal(resolvedQr.data.resource.location.floor, 'Complaint Test Floor')
  assert.equal(resolvedQr.data.resource.location.room, 'Complaint Test Classroom')
  assert.equal('lastCleanedAt' in resolvedQr.data.resource, true)
  const dropdownResources = await request('/complaints/resources', { cookie: studentSessionCookie })
  assert.equal(dropdownResources.status, 200)
  assert.ok(dropdownResources.data.resources.some((item) => item._id === classroom._id))
  assert.equal((await request(`/complaints/resources/resolve?qrValue=${encodeURIComponent(qrValue)}`, { cookie: studentSessionCookie })).data.resource._id, classroom._id)
  assert.equal((await request('/complaints/resources/resolve?qrValue=ISWACHH:NOT-A-RESOURCE', { cookie: studentSessionCookie })).status, 404)
  assert.equal((await request('/complaints', { cookie: workerCookie })).status, 200)

  const student = await User.findOne({ email: studentEmail }).select('_id')
  const dueAt = new Date(Date.now() + 24 * 60 * 60 * 1000)
  const outsideBuilding = (await createResource({ name: 'Outside Complaint Building', type: 'building' })).data.resource
  const outsideBlock = (await createResource({ name: 'Outside Complaint Block', type: 'block', parentId: outsideBuilding._id })).data.resource
  const outsideFloor = (await createResource({ name: 'Outside Complaint Floor', type: 'floor', parentId: outsideBlock._id })).data.resource
  const outsideClassroom = (await createResource({ name: 'Outside Complaint Classroom', type: 'classroom', parentId: outsideFloor._id })).data.resource
  const outsideComplaint = await Complaint.create({
    title: 'Complaint outside supervisor scope',
    category: 'unclean-classroom',
    description: 'This report belongs to a campus area not assigned to the signed-in supervisor.',
    reporter: student._id,
    resource: outsideClassroom._id,
    status: 'open',
    resolutionDueAt: dueAt,
    photos: [{ filename: '00000000-0000-4000-8000-000000000001.jpg', mimeType: 'image/jpeg', size: 4 }],
  })
  assert.equal((await request(`/complaints/${outsideComplaint._id}`, { cookie: supervisorCookie })).status, 404)
  assert.equal((await request(`/complaints/${outsideComplaint._id}/audit`, { cookie: supervisorCookie })).status, 404)
  assert.equal((await requestRaw(`/complaints/${outsideComplaint._id}/photos/${outsideComplaint.photos[0].filename}`, supervisorCookie)).status, 404)
  assert.equal((await request('/complaints', { cookie: supervisorCookie })).data.complaints.some((item) => item._id === outsideComplaint._id.toString()), false)
  assert.equal((await request(`/complaints/${outsideComplaint._id}/assign`, {
    method: 'PATCH',
    cookie: supervisorCookie,
    body: { supervisorId: supervisor._id.toString() },
  })).status, 404)
  const duplicates = await Complaint.create([
    {
      title: 'Water leak near classroom sink',
      category: 'water-leakage',
      description: 'Water pools near the sink and leaves the classroom floor wet.',
      reporter: student._id,
      resource: classroom._id,
      status: 'open',
      resolutionDueAt: dueAt,
    },
    {
      title: 'Leaking sink in the classroom',
      category: 'water-leakage',
      description: 'The classroom sink is leaking and water remains on the floor.',
      reporter: student._id,
      resource: classroom._id,
      status: 'open',
      resolutionDueAt: dueAt,
    },
  ])
  resourceIds.push(classroom._id)

  const invalidPhotoForm = new FormData()
  invalidPhotoForm.append('qrValue', qrValue)
  invalidPhotoForm.append('category', 'water-leakage')
  invalidPhotoForm.append('description', 'Water is leaking from the classroom sink.')
  invalidPhotoForm.append('photos', new Blob([new Uint8Array([0, 0, 0, 0])], { type: 'image/jpeg' }), 'invalid.jpg')
  assert.equal((await request('/complaints', { method: 'POST', cookie: studentSessionCookie, formData: invalidPhotoForm })).status, 400)

  const complaintForm = new FormData()
  complaintForm.append('qrValue', qrValue)
  complaintForm.append('category', 'water-leakage')
  complaintForm.append('description', 'Water is leaking near the classroom sink and wetting the floor.')
  complaintForm.append('photos', new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' }), 'leak.jpg')
  const created = await request('/complaints', { method: 'POST', cookie: studentSessionCookie, formData: complaintForm })
  assert.equal(created.status, 201)
  assert.equal(created.data.complaint.status, 'open')
  assert.equal(created.data.complaint.reporter._id, student._id.toString())
  assert.equal(created.data.complaint.photos.length, 1)
  assert.equal(created.data.similarReportsFound, true)
  const complaintId = created.data.complaint._id
  const photoFilename = created.data.complaint.photos[0].filename
  assert.equal((await request(`/complaints/${complaintId}/audit`, { cookie: studentSessionCookie })).status, 403)

  const photoResponse = await requestRaw(`/complaints/${complaintId}/photos/${photoFilename}`, studentSessionCookie)
  assert.equal(photoResponse.status, 200)
  assert.match(photoResponse.headers.get('content-type'), /image\/jpeg/)
  assert.equal((await photoResponse.arrayBuffer()).byteLength, 4)
  const publicPhotoResponse = await fetch(`${apiBase.replace(/\/api$/, '')}/uploads/complaints/${photoFilename}`)
  assert.equal(publicPhotoResponse.status, 404)
  assert.equal((await requestRaw(`/complaints/${complaintId}/photos/${photoFilename}`, facultyCookie)).status, 404)
  assert.equal((await request(`/complaints/${complaintId}`, { cookie: facultyCookie })).status, 404)

  const linked = await request(`/complaints/${complaintId}/link`, {
    method: 'PATCH',
    cookie: supervisorCookie,
    body: { targetComplaintId: duplicates[0]._id.toString() },
  })
  assert.equal(linked.status, 200)
  assert.equal(linked.data.complaint.linkedComplaint._id, duplicates[0]._id.toString())
  assert.equal((await request(`/complaints/${complaintId}/link`, {
    method: 'PATCH',
    cookie: supervisorCookie,
    body: { targetComplaintId: duplicates[1]._id.toString() },
  })).status, 409)

  const candidates = await request(`/complaints/endorsement-candidates?resourceId=${encodeURIComponent(classroom.resourceId)}&category=water-leakage`, { cookie: facultyCookie })
  assert.equal(candidates.status, 200)
  assert.ok(candidates.data.complaints.some((item) => item._id === duplicates[0]._id.toString()))
  const endorsement = await request(`/complaints/${duplicates[0]._id}/endorse`, { method: 'POST', cookie: facultyCookie })
  assert.equal(endorsement.status, 200)
  assert.equal(endorsement.data.endorsementCount, 1)
  assert.equal((await request(`/complaints/${duplicates[0]._id}/endorse`, { method: 'POST', cookie: facultyCookie })).status, 409)
  assert.equal((await request(`/complaints/${duplicates[0]._id}`, { cookie: facultyCookie })).status, 404)
  assert.equal((await request(`/complaints/${duplicates[0]._id}`, { cookie: unrelatedContractorCookie })).status, 404)

  assert.equal((await request(`/complaints/${complaintId}/status`, {
    method: 'PATCH',
    cookie: supervisorCookie,
    body: { status: 'in-progress' },
  })).status, 409)
  assert.equal((await request(`/complaints/${duplicates[0]._id}/status`, {
    method: 'PATCH',
    cookie: supervisorCookie,
    body: { status: 'resolved' },
  })).status, 409)
  const targetAssignment = await request(`/complaints/${duplicates[0]._id}/assign`, {
    method: 'PATCH',
    cookie: supervisorCookie,
    body: { responsibleTeam: 'Campus plumbing team', contractorId: contractor._id.toString() },
  })
  assert.equal(targetAssignment.status, 200, JSON.stringify(targetAssignment.data))
  assert.equal(targetAssignment.data.complaint.status, 'assigned')
  assert.equal(targetAssignment.data.complaint.linkedTask.assignedContractor._id, contractor._id.toString())
  assert.equal((await request(`/complaints/${duplicates[0]._id}`, { cookie: contractorCookie })).status, 200)
  assert.equal((await request(`/complaints/${duplicates[0]._id}`, { cookie: workerCookie })).status, 404)
  assert.equal((await request(`/complaints/${duplicates[0]._id}/updates`, {
    method: 'POST',
    cookie: supervisorCookie,
    body: { message: 'A facilities team member has started checking the sink.' },
  })).status, 200)
  assert.equal((await request(`/complaints/${duplicates[0]._id}/updates`, {
    method: 'POST',
    cookie: studentSessionCookie,
    body: { message: 'I want to change the supervisor decision.' },
  })).status, 403)
  assert.equal((await request(`/complaints/${duplicates[0]._id}/confirm`, {
    method: 'POST',
    cookie: studentSessionCookie,
    body: { cleanlinessRating: 5 },
  })).status, 409)
  assert.equal((await request(`/complaints/${duplicates[0]._id}/reopen`, {
    method: 'POST',
    cookie: studentSessionCookie,
    body: { reason: 'The issue is still present in the classroom.' },
  })).status, 409)

  const complaintAudit = await request(`/complaints/${complaintId}/audit`, { cookie: supervisorCookie })
  assert.equal(complaintAudit.status, 200)
  assert.ok(complaintAudit.data.events.some((event) => event.action === 'complaint-submitted'))
  assert.ok(complaintAudit.data.events.some((event) => event.action === 'complaint-linked'))
  assert.equal((await request(`/complaints/${complaintId}/audit`, { method: 'DELETE', cookie: supervisorCookie })).status, 404)

  const policy = await request('/complaints/policy', {
    method: 'PATCH',
    cookie: adminCookie,
    body: {
      resolutionHours: Object.fromEntries(COMPLAINT_CATEGORIES.map((category) => [category, 1])),
      escalationAfterHours: 1,
    },
  })
  assert.equal(policy.status, 200)
  assert.equal(policy.data.policy.resolutionHours['water-leakage'], 1)
  assert.equal((await request('/complaints/policy', {
    method: 'PATCH',
    cookie: studentSessionCookie,
    body: {
      resolutionHours: Object.fromEntries(COMPLAINT_CATEGORIES.map((category) => [category, 1])),
      escalationAfterHours: 1,
    },
  })).status, 403)
  await Complaint.updateOne(
    { _id: duplicates[0]._id },
    { $set: { resolutionDueAt: new Date(Date.now() - 2 * 60 * 60 * 1000) }, $unset: { supervisorEscalatedAt: 1, escalatedAt: 1 } },
  )
  const escalations = await escalateOverdueComplaints(new Date())
  assert.equal(escalations.supervisorEscalations, 1)
  assert.equal(escalations.adminEscalations, 1)
  assert.deepEqual(await escalateOverdueComplaints(new Date()), { supervisorEscalations: 0, adminEscalations: 0 })
  const escalated = await Complaint.findById(duplicates[0]._id).lean()
  assert.deepEqual(escalated.escalationHistory.map((entry) => entry.level), ['supervisor', 'admin'])
  const escalationAudit = await request(`/complaints/${duplicates[0]._id}/audit`, { cookie: supervisorCookie })
  assert.equal(escalationAudit.data.events.filter((event) => event.action === 'complaint-escalated').length, 2)
  assert.equal((await Complaint.findById(complaintId).select('escalationHistory').lean()).escalationHistory.length, 0)

  const studentNotifications = await request('/complaints/notifications', { cookie: studentSessionCookie })
  assert.equal(studentNotifications.status, 200)
  assert.ok(studentNotifications.data.notifications.some((notification) => notification.complaint?._id === complaintId))
  const supervisorNotifications = await request('/complaints/notifications', { cookie: supervisorCookie })
  assert.equal(supervisorNotifications.status, 200)
  assert.ok(supervisorNotifications.data.notifications.some((notification) => notification.type === 'overdue'))
  assert.ok((await request('/complaints', { cookie: adminCookie })).data.complaints.length >= 3)
})

test('complaint cleaning tasks enforce assignment, QR, after-photo approval, reporter feedback, and private role scope', async () => {
  const [admin, supervisor, contractor, worker, secondWorker, secondContractor, faculty] = await Promise.all([
    User.findOne({ email: adminEmail }).select('_id'),
    User.findOne({ email: `managed-supervisor-${emailSuffix}@auth-test.invalid` }).select('_id'),
    User.findOne({ email: `managed-contractor-${emailSuffix}@auth-test.invalid` }).select('_id'),
    User.findOne({ email: `managed-worker-${emailSuffix}@auth-test.invalid` }).select('_id'),
    User.findOne({ email: `managed-worker-two-${emailSuffix}@auth-test.invalid` }).select('_id'),
    User.findOne({ email: `managed-contractor-two-${emailSuffix}@auth-test.invalid` }).select('_id'),
    User.findOne({ email: facultyEmail }).select('_id'),
  ])
  const adminCookie = await createSessionCookie(admin._id)
  const supervisorCookie = await createSessionCookie(supervisor._id)
  const contractorCookie = await createSessionCookie(contractor._id)
  const workerCookie = await createSessionCookie(worker._id)
  const secondWorkerCookie = await createSessionCookie(secondWorker._id)
  const unrelatedContractorCookie = await createSessionCookie(secondContractor._id)
  const facultyCookie = await createSessionCookie(faculty._id)

  const createResource = async (body) => {
    const response = await request('/admin/resources', { method: 'POST', cookie: adminCookie, body })
    assert.equal(response.status, 201, JSON.stringify(response.data))
    resourceIds.push(response.data.resource._id)
    return response.data.resource
  }
  const building = await createResource({ name: 'Complaint Workflow Building', type: 'building' })
  const block = await createResource({ name: 'Complaint Workflow Block', type: 'block', parentId: building._id })
  const floor = await createResource({ name: 'Complaint Workflow Floor', type: 'floor', parentId: block._id })
  const restroom = await createResource({ name: 'Complaint Workflow Restroom', type: 'washroom', parentId: floor._id })
  const qrValue = `ISWACHH:${restroom.resourceId}`
  await Promise.all([
    User.updateOne({ _id: supervisor._id }, { $addToSet: { assignedAreas: floor._id } }),
    User.updateOne({ _id: contractor._id }, { $addToSet: { assignedAreas: floor._id } }),
  ])

  const reportForm = new FormData()
  reportForm.append('qrValue', qrValue)
  reportForm.append('category', 'dirty-washroom')
  reportForm.append('description', 'The restroom floor is wet and the wash basin needs cleaning.')
  reportForm.append('photos', new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' }), 'before.jpg')
  const reported = await request('/complaints', { method: 'POST', cookie: studentSessionCookie, formData: reportForm })
  assert.equal(reported.status, 201)
  const complaintId = reported.data.complaint._id
  const beforeFilename = reported.data.complaint.photos[0].filename
  assert.equal((await request(`/complaints/${complaintId}`, { cookie: facultyCookie })).status, 404)
  assert.equal((await request(`/complaints/${complaintId}`, { cookie: contractorCookie })).status, 404)

  const assigned = await request(`/complaints/${complaintId}/assign`, {
    method: 'PATCH',
    cookie: supervisorCookie,
    body: { contractorId: contractor._id.toString() },
  })
  assert.equal(assigned.status, 200, JSON.stringify(assigned.data))
  const taskId = assigned.data.complaint.linkedTask._id
  assert.ok(taskId)
  assert.equal((await request(`/complaints/${complaintId}/status`, {
    method: 'PATCH',
    cookie: supervisorCookie,
    body: { status: 'resolved' },
  })).status, 409)
  assert.equal((await request(`/complaints/${complaintId}/photos/${beforeFilename}`, { cookie: unrelatedContractorCookie })).status, 404)
  assert.equal((await requestRaw(`/complaints/${complaintId}/photos/${beforeFilename}`, contractorCookie)).status, 200)
  assert.equal((await request(`/complaints/${complaintId}`, { cookie: unrelatedContractorCookie })).status, 404)

  const assignedWorker = await request(`/tasks/${taskId}/assign-worker`, {
    method: 'PATCH',
    cookie: contractorCookie,
    body: { workerId: worker._id.toString() },
  })
  assert.equal(assignedWorker.status, 200)
  const workerComplaint = await request(`/complaints/${complaintId}`, { cookie: workerCookie })
  assert.equal(workerComplaint.status, 200)
  const workerTasks = await request('/tasks', { cookie: workerCookie })
  const complaintTask = workerTasks.data.tasks.find((task) => task.id === taskId)
  assert.equal(complaintTask.complaint.title, reported.data.complaint.title)
  assert.match(complaintTask.complaint.description, /wash basin/)
  assert.equal(complaintTask.complaint.photos.length, 1)
  assert.equal((await request(`/complaints/${complaintId}`, { cookie: secondWorkerCookie })).status, 404)
  assert.equal((await request('/tasks', { cookie: unrelatedContractorCookie })).data.tasks.some((task) => task.id === taskId), false)
  assert.equal((await request(`/tasks/${taskId}/start`, { method: 'POST', cookie: workerCookie })).status, 409)
  assert.equal((await request(`/tasks/${taskId}/verify`, {
    method: 'PATCH',
    cookie: studentSessionCookie,
    body: { action: 'approve' },
  })).status, 403)

  async function startTask(taskWorkerCookie) {
    assert.equal((await request(`/tasks/${taskId}/verify-resource`, {
      method: 'POST',
      cookie: taskWorkerCookie,
      body: { qrValue: 'ISWACHH:WRONG-RESOURCE' },
    })).status, 400)
    assert.equal((await request(`/tasks/${taskId}/verify-resource`, {
      method: 'POST',
      cookie: taskWorkerCookie,
      body: { qrValue },
    })).status, 200)
    assert.equal((await request(`/tasks/${taskId}/start`, { method: 'POST', cookie: taskWorkerCookie })).status, 200)
  }
  async function submitAfterOnly(taskWorkerCookie) {
    const noAfter = await request(`/tasks/${taskId}/submit`, {
      method: 'POST',
      cookie: taskWorkerCookie,
      formData: cleaningEvidenceForm({ includeBefore: false, includeAfter: false }),
    })
    assert.equal(noAfter.status, 400)
    return request(`/tasks/${taskId}/submit`, {
      method: 'POST',
      cookie: taskWorkerCookie,
      formData: cleaningEvidenceForm({ includeBefore: false }),
    })
  }
  async function submitAndReject(taskWorkerCookie, reason) {
    await startTask(taskWorkerCookie)
    const submitted = await submitAfterOnly(taskWorkerCookie)
    assert.equal(submitted.status, 201, JSON.stringify(submitted.data))
    assert.equal(submitted.data.submission.beforePhotos.length, 0)
    assert.equal(submitted.data.submission.afterPhotos.length, 1)
    const rejected = await request(`/tasks/${taskId}/verify`, {
      method: 'PATCH',
      cookie: supervisorCookie,
      body: { action: 'reject', reason },
    })
    assert.equal(rejected.status, 200, JSON.stringify(rejected.data))
  }

  await submitAndReject(workerCookie, 'The basin area still needs attention.')
  let complaint = await Complaint.findById(complaintId).select('status rejectionCount').lean()
  assert.equal(complaint.status, 'assigned')
  assert.equal(complaint.rejectionCount, 1)

  assert.equal((await request(`/tasks/${taskId}/assign-worker`, {
    method: 'PATCH',
    cookie: contractorCookie,
    body: { workerId: secondWorker._id.toString() },
  })).status, 200)
  await submitAndReject(secondWorkerCookie, 'The floor remains wet after cleaning.')
  complaint = await Complaint.findById(complaintId).select('status rejectionCount qualityEscalatedAt').lean()
  assert.equal(complaint.status, 'assigned')
  assert.equal(complaint.rejectionCount, 2)
  assert.ok(complaint.qualityEscalatedAt)

  assert.equal((await request(`/tasks/${taskId}/assign-worker`, {
    method: 'PATCH',
    cookie: contractorCookie,
    body: { workerId: worker._id.toString() },
  })).status, 200)
  await startTask(workerCookie)
  const approvedSubmission = await submitAfterOnly(workerCookie)
  assert.equal(approvedSubmission.status, 201)
  assert.equal(approvedSubmission.data.submission.beforePhotos.length, 0)
  const approved = await request(`/tasks/${taskId}/verify`, {
    method: 'PATCH',
    cookie: supervisorCookie,
    body: { action: 'approve' },
  })
  assert.equal(approved.status, 200, JSON.stringify(approved.data))
  complaint = await Complaint.findById(complaintId).select('status rejectionCount').lean()
  assert.equal(complaint.status, 'resolved')

  const reporterView = await request(`/complaints/${complaintId}`, { cookie: studentSessionCookie })
  assert.equal(reporterView.status, 200)
  assert.equal(reporterView.data.complaint.photos.length, 1)
  const verifiedPhotos = reporterView.data.complaint.linkedTask.latestSubmission.afterPhotos
  assert.equal(verifiedPhotos.length, 1)
  const afterPhotoPath = verifiedPhotos[0].path
  assert.equal((await requestRaw(afterPhotoPath, studentSessionCookie)).status, 200)
  assert.equal((await requestRaw(afterPhotoPath, facultyCookie)).status, 404)
  assert.equal((await requestRaw(afterPhotoPath, secondWorkerCookie)).status, 404)

  const closed = await request(`/complaints/${complaintId}/confirm`, {
    method: 'POST',
    cookie: studentSessionCookie,
    body: { cleanlinessRating: 5, ratingComment: 'The restroom is clean now.' },
  })
  assert.equal(closed.status, 200)
  assert.equal(closed.data.complaint.status, 'closed')
  const reopened = await request(`/complaints/${complaintId}/reopen`, {
    method: 'POST',
    cookie: studentSessionCookie,
    body: { reason: 'The restroom needs another cleaning pass.' },
  })
  assert.equal(reopened.status, 200)
  assert.equal(reopened.data.complaint.status, 'open')
  assert.equal((await CleaningTask.findById(taskId).select('status assignedWorker latestSubmission').lean()).status, 'pending')

  const reassigned = await request(`/complaints/${complaintId}/assign`, {
    method: 'PATCH',
    cookie: supervisorCookie,
    body: { contractorId: contractor._id.toString() },
  })
  assert.equal(reassigned.status, 200)
  assert.equal((await request(`/tasks/${taskId}/assign-worker`, {
    method: 'PATCH',
    cookie: contractorCookie,
    body: { workerId: secondWorker._id.toString() },
  })).status, 200)
  await startTask(secondWorkerCookie)
  assert.equal((await submitAfterOnly(secondWorkerCookie)).status, 201)
  assert.equal((await request(`/tasks/${taskId}/verify`, {
    method: 'PATCH',
    cookie: supervisorCookie,
    body: { action: 'approve' },
  })).status, 200)
  const reopenedAgain = await request(`/complaints/${complaintId}/reopen`, {
    method: 'POST',
    cookie: studentSessionCookie,
    body: { reason: 'The cleaning result did not last.' },
  })
  assert.equal(reopenedAgain.status, 200)
  assert.equal(reopenedAgain.data.complaint.reopenCount, 2)
  assert.ok(reopenedAgain.data.complaint.qualityEscalatedAt)
  assert.equal((await request('/complaints/notifications', { cookie: await createSessionCookie(admin._id) })).data.notifications.some((item) => item.type === 'escalated'), true)
  assert.equal((await request(`/complaints/${complaintId}`, { cookie: studentSessionCookie })).data.complaint.status, 'open')

  const noPhotoForm = new FormData()
  noPhotoForm.append('qrValue', qrValue)
  noPhotoForm.append('category', 'dirty-washroom')
  noPhotoForm.append('description', 'The restroom has an overflowing bin that needs emptying.')
  noPhotoForm.append('actionAt', new Date().toISOString())
  noPhotoForm.append('clientRequestId', `offline-complaint-${emailSuffix}`)
  const noPhotoReport = await request('/complaints', { method: 'POST', cookie: studentSessionCookie, formData: noPhotoForm })
  assert.equal(noPhotoReport.status, 201)
  const duplicateOfflineReport = await request('/complaints', { method: 'POST', cookie: studentSessionCookie, formData: noPhotoForm })
  assert.equal(duplicateOfflineReport.status, 200)
  assert.equal(duplicateOfflineReport.data.duplicate, true)
  assert.equal(duplicateOfflineReport.data.complaint._id, noPhotoReport.data.complaint._id)
  const noPhotoComplaintId = noPhotoReport.data.complaint._id
  assert.equal(noPhotoReport.data.complaint.photos.length, 0)
  const noPhotoAssigned = await request(`/complaints/${noPhotoComplaintId}/assign`, {
    method: 'PATCH',
    cookie: supervisorCookie,
    body: { contractorId: contractor._id.toString() },
  })
  assert.equal(noPhotoAssigned.status, 200)
  const noPhotoTaskId = noPhotoAssigned.data.complaint.linkedTask._id
  assert.equal((await request(`/tasks/${noPhotoTaskId}/assign-worker`, {
    method: 'PATCH',
    cookie: contractorCookie,
    body: { workerId: worker._id.toString() },
  })).status, 200)
  assert.equal((await request(`/tasks/${noPhotoTaskId}/verify-resource`, {
    method: 'POST',
    cookie: workerCookie,
    body: { qrValue },
  })).status, 200)
  assert.equal((await request(`/tasks/${noPhotoTaskId}/start`, { method: 'POST', cookie: workerCookie })).status, 200)
  const noPhotoSubmissionForm = cleaningEvidenceForm({ includeBefore: false })
  noPhotoSubmissionForm.append('actionAt', new Date().toISOString())
  noPhotoSubmissionForm.append('clientRequestId', `offline-task-${emailSuffix}`)
  const noPhotoSubmission = await request(`/tasks/${noPhotoTaskId}/submit`, {
    method: 'POST',
    cookie: workerCookie,
    formData: noPhotoSubmissionForm,
  })
  assert.equal(noPhotoSubmission.status, 201)
  const duplicateTaskSubmission = await request(`/tasks/${noPhotoTaskId}/submit`, {
    method: 'POST',
    cookie: workerCookie,
    formData: noPhotoSubmissionForm,
  })
  assert.equal(duplicateTaskSubmission.status, 201)
  assert.equal(duplicateTaskSubmission.data.submission._id, noPhotoSubmission.data.submission._id)
  assert.equal((await request(`/tasks/${noPhotoTaskId}/verify`, {
    method: 'PATCH',
    cookie: supervisorCookie,
    body: { action: 'approve' },
  })).status, 200)
  const noPhotoReporterView = await request(`/complaints/${noPhotoComplaintId}`, { cookie: studentSessionCookie })
  assert.equal(noPhotoReporterView.status, 200)
  assert.equal(noPhotoReporterView.data.complaint.photos.length, 0)
  assert.equal(noPhotoReporterView.data.complaint.linkedTask.latestSubmission.afterPhotos.length, 1)
})

test('analytics use scoped MongoDB records and export PDF and Excel reports', async () => {
  const admin = await User.findOne({ email: adminEmail }).select('_id')
  const adminCookie = await createSessionCookie(admin._id)
  const resource = await CampusResource.findOne({
    _id: { $in: resourceIds },
    type: 'classroom',
  }).select('_id resourceId parent')
  assert.ok(resource)
  const unavailableResource = await CampusResource.create({
    resourceId: `SCET-ANALYTICS-${emailSuffix}`,
    name: 'Analytics resource without a cleaning rating',
    type: 'facility',
    parent: resource.parent,
    cleaningFrequency: 'daily',
  })
  resourceIds.push(unavailableResource._id)
  const resourceFloor = await CampusResource.findById(resource.parent).select('parent').lean()
  const assignedBlock = await CampusResource.findById(resourceFloor.parent).select('parent').lean()
  const outsideBlock = await CampusResource.create({
    resourceId: `SCET-ANALYTICS-B-${emailSuffix}`,
    name: 'Unassigned analytics block',
    type: 'block',
    parent: assignedBlock.parent,
  })
  const outsideResource = await CampusResource.create({
    resourceId: `SCET-ANALYTICS-U-${emailSuffix}`,
    name: 'Unassigned analytics facility',
    type: 'facility',
    parent: outsideBlock._id,
  })
  resourceIds.push(outsideBlock._id, outsideResource._id)

  const task = await CleaningTask.create({
    title: 'Analytics integration cleaning',
    resource: resource._id,
    scheduledAt: new Date(Date.now() - 60_000),
    completedAt: new Date(),
    status: 'completed',
  })
  await CleaningRecord.create({
    task: task._id,
    resource: resource._id,
    performedBy: admin._id,
    completedAt: task.completedAt,
    hygieneScore: 88,
    verifiedBy: admin._id,
    verifiedAt: new Date(),
  })
  const reporter = await User.findOne({ email: studentEmail }).select('_id')
  await Complaint.create({
    title: 'Analytics integration complaint',
    category: 'unclean-classroom',
    description: 'A new test report used to verify live analytics values.',
    reporter: reporter._id,
    resource: resource._id,
    status: 'open',
    resolutionDueAt: new Date(Date.now() + 60 * 60 * 1000),
  })
  await Complaint.create({
    title: 'Unassigned analytics complaint',
    category: 'water-leakage',
    description: 'A separate unassigned campus location needs attention.',
    reporter: reporter._id,
    resource: outsideResource._id,
    status: 'open',
    resolutionDueAt: new Date(Date.now() + 60 * 60 * 1000),
  })

  const analyticsResponse = await request('/analytics', { cookie: adminCookie })
  assert.equal(analyticsResponse.status, 200)
  const analytics = analyticsResponse.data.analytics
  assert.ok(analytics.metrics.scheduledTasks >= 1)
  assert.ok(analytics.metrics.completedTasks >= 1)
  assert.equal(analytics.metrics.completionPercent > 0, true)
  assert.ok(analytics.issueFrequency.some((issue) => issue.category === 'unclean-classroom'))
  const hygiene = analytics.resourceHygiene.find((item) => item.resourceId === resource.resourceId)
  assert.ok(hygiene)
  assert.equal(hygiene.averageVerifiedRating, 88)
  assert.ok(hygiene.hygieneScore >= 0 && hygiene.hygieneScore <= 100)
  const onTimeScore = 100 * Math.min(hygiene.completedCleaning / hygiene.totalScheduled, 1)
  const ratingScore = Math.max(0, Math.min(hygiene.averageVerifiedRating, 100))
  const complaintScore = Math.max(0, 100 - (20 * hygiene.complaintCount))
  const expectedScore = Math.round(((0.40 * onTimeScore) + (0.30 * ratingScore) + (0.30 * complaintScore)) * 10) / 10
  assert.equal(hygiene.hygieneScore, expectedScore)
  assert.equal(analytics.resourceHygiene.find((item) => item.resourceId === unavailableResource.resourceId).hygieneScore, null)
  assert.ok(analytics.dailyTrend.some((item) => item.scheduled >= 1))
  assert.ok(analytics.monthlyTrend.length === 12)
  assert.ok(analytics.heatmap.some((item) => item.type === 'block'))

  const hotspots = await request('/analytics/hotspots', { cookie: adminCookie })
  assert.equal(hotspots.status, 200)
  assert.equal(hotspots.data.source, 'live-database')
  assert.ok(hotspots.data.hotspots.some((item) => item.resource.resourceId === resource.resourceId
    && item.categories.some((category) => category.category === 'unclean-classroom' && category.count >= 1)))
  assert.ok(hotspots.data.hotspots.some((item) => item.resource.resourceId === outsideResource.resourceId))
  assert.equal((await request('/analytics/hotspots?limit=51', { cookie: adminCookie })).status, 400)

  const supervisor = await User.findOne({ email: `managed-supervisor-${emailSuffix}@auth-test.invalid` }).select('_id')
  assert.ok(supervisor)
  const supervisorAnalytics = await request('/analytics', { cookie: await createSessionCookie(supervisor._id) })
  assert.equal(supervisorAnalytics.status, 200)
  assert.ok(supervisorAnalytics.data.analytics.resourceHygiene.some((item) => item.resourceId === resource.resourceId))
  const supervisorHotspots = await request('/analytics/hotspots', { cookie: await createSessionCookie(supervisor._id) })
  assert.equal(supervisorHotspots.status, 200)
  assert.ok(supervisorHotspots.data.hotspots.some((item) => item.resource.resourceId === resource.resourceId))
  assert.equal(supervisorHotspots.data.hotspots.some((item) => item.resource.resourceId === outsideResource.resourceId), false)
  const unassignedSupervisor = await User.create({
    fullName: 'Unassigned Test Supervisor',
    email: unassignedSupervisorEmail,
    passwordHash: await bcrypt.hash(demoPassword, 4),
    role: 'supervisor',
    status: 'active',
  })
  const emptyScopeHotspots = await request('/analytics/hotspots', { cookie: await createSessionCookie(unassignedSupervisor._id) })
  assert.equal(emptyScopeHotspots.status, 200)
  assert.ok(emptyScopeHotspots.data.hotspots.some((item) => item.resource.resourceId === outsideResource.resourceId))
  assert.equal((await request('/analytics', { cookie: studentSessionCookie })).status, 403)
  assert.equal((await request('/analytics/hotspots', { cookie: studentSessionCookie })).status, 403)
  assert.equal((await request('/analytics/reports/daily-cleaning?format=pdf&date=2026-02-31', { cookie: adminCookie })).status, 400)

  const today = new Date().toISOString().slice(0, 10)
  const pdfResponse = await requestRaw(`/analytics/reports/daily-cleaning?format=pdf&date=${today}`, adminCookie)
  assert.equal(pdfResponse.status, 200)
  assert.match(pdfResponse.headers.get('content-type'), /application\/pdf/)
  const pdfBuffer = Buffer.from(await pdfResponse.arrayBuffer())
  assert.equal(pdfBuffer.subarray(0, 4).toString(), '%PDF')

  const excelResponse = await requestRaw('/analytics/reports/resource-hygiene?format=xlsx', adminCookie)
  assert.equal(excelResponse.status, 200)
  assert.match(excelResponse.headers.get('content-type'), /spreadsheetml/)
  const excelBuffer = Buffer.from(await excelResponse.arrayBuffer())
  assert.equal(excelBuffer.subarray(0, 2).toString(), 'PK')

  const month = new Date().toISOString().slice(0, 7)
  const additionalReports = [
    `/analytics/reports/monthly-cleaning?format=xlsx&month=${month}`,
    '/analytics/reports/worker-performance?format=xlsx',
    '/analytics/reports/contractor-performance?format=pdf',
    `/analytics/reports/complaint-reports?format=pdf&month=${month}`,
    '/analytics/reports/resource-hygiene?format=pdf',
  ]
  for (const reportPath of additionalReports) {
    const response = await requestRaw(reportPath, adminCookie)
    assert.equal(response.status, 200, reportPath)
    assert.ok((await response.arrayBuffer()).byteLength > 0, reportPath)
  }
})

test('admin JSON staff import validates, deduplicates, records privacy-safe history, and enforces RBAC', async () => {
  const admin = await User.findOne({ email: adminEmail }).select('_id')
  const adminCookie = await createSessionCookie(admin._id)
  const importPassword = 'PrivateBatchPassword@2026'
  const records = [
    { fullName: 'Samira Nair', email: importedStaffEmail, role: 'contractor', employeeId: `IMP-${emailSuffix}` },
    { fullName: 'Invalid Example', email: 'not-an-email', role: 'administrator', employeeId: '' },
    { fullName: 'Duplicate Email', email: importedStaffEmail, role: 'worker', employeeId: `IMP-DUP-${emailSuffix}` },
    { fullName: 'Existing Account', email: `managed-worker-${emailSuffix}@auth-test.invalid`, role: 'worker', employeeId: `IMP-EXIST-${emailSuffix}` },
    { fullName: 'Existing Employee ID', email: `unique-${emailSuffix}@auth-test.invalid`, role: 'worker', employeeId: `TEST-${emailSuffix}` },
  ]

  const preview = await request('/admin/staff/import/preview', {
    method: 'POST',
    cookie: adminCookie,
    body: { records, fileName: importFileName },
  })
  assert.equal(preview.status, 200)
  assert.equal(preview.data.preview.totalRows, 5)
  assert.equal(preview.data.preview.validCount, 1)
  assert.equal(preview.data.preview.failedCount, 4)
  assert.deepEqual(preview.data.preview.validRecords.map((record) => record.email), [importedStaffEmail])
  assert.equal(await User.exists({ email: importedStaffEmail }), null)

  const overLimitRecords = Array.from({ length: 51 }, (_, index) => ({
    fullName: `Sample Import ${index + 1}`,
    email: `limit-${index}-${emailSuffix}@auth-test.invalid`,
    role: 'worker',
    employeeId: `LIMIT-${index}-${emailSuffix}`,
  }))
  const overLimit = await request('/admin/staff/import/preview', {
    method: 'POST',
    cookie: adminCookie,
    body: { records: overLimitRecords },
  })
  assert.equal(overLimit.data.preview.validCount, 0)
  assert.equal(overLimit.data.preview.failedCount, 51)

  const imported = await request('/admin/staff/import', {
    method: 'POST',
    cookie: adminCookie,
    body: { records, fileName: importFileName, initialPassword: importPassword },
  })
  assert.equal(imported.status, 201)
  staffImportHistoryIds.push(imported.data.historyId)
  assert.equal(imported.data.summary.importedRows, 1)
  assert.equal(imported.data.summary.failedRows, 4)
  assert.equal(JSON.stringify(imported.data).includes(importPassword), false)
  assert.equal((await User.findOne({ email: importedStaffEmail }).select('role status employeeId').lean()).status, 'active')
  assert.equal((await User.findOne({ email: importedStaffEmail }).select('employeeId').lean()).employeeId, `IMP-${emailSuffix}`.toUpperCase())

  const history = await request('/admin/staff/imports?limit=5', { cookie: adminCookie })
  assert.equal(history.status, 200)
  const historyEntry = history.data.imports.find((entry) => entry._id === imported.data.historyId)
  assert.ok(historyEntry)
  assert.equal(historyEntry.fileName, importFileName)
  assert.equal(historyEntry.importedRows, 1)
  assert.equal(JSON.stringify(historyEntry).includes(importPassword), false)
  const importedUser = await User.findOne({ email: importedStaffEmail }).select('+passwordHash')
  assert.equal(await bcrypt.compare(importPassword, importedUser.passwordHash), true)

  assert.equal((await request('/admin/staff/import/preview', {
    method: 'POST',
    cookie: studentSessionCookie,
    body: { records },
  })).status, 403)
  assert.equal((await request('/admin/staff/imports', { cookie: studentSessionCookie })).status, 403)
  assert.equal((await request('/admin/staff/import', {
    method: 'POST',
    cookie: studentSessionCookie,
    body: { records, initialPassword: importPassword },
  })).status, 403)
})

test('successful logins do not consume the rate limit but repeated failures do', async () => {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const successfulLogin = await request('/auth/login', {
      method: 'POST',
      body: { email: rateLimitLoginEmail, password: demoPassword },
    })
    assert.equal(successfulLogin.status, 200)
  }

  let blocked
  for (let attempt = 0; attempt < 15; attempt += 1) {
    blocked = await request('/auth/login', {
      method: 'POST',
      body: { email: `rate-limit-${attempt}-${emailSuffix}@auth-test.invalid`, password: 'InvalidPassword@2026' },
    })
    if (blocked.status === 429) break
  }
  assert.equal(blocked.status, 429)
})
