import mongoose from 'mongoose'

export const STAFF_ROLES = ['worker', 'contractor', 'supervisor']

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const phonePattern = /^[0-9+().\-\s]{7,24}$/

export function normalizeStaffFields(body, { creating = false, currentRole } = {}) {
  const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : ''
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const role = creating ? body.role : currentRole
  const phone = typeof body.phone === 'string' ? body.phone.trim() : ''
  const employeeId = typeof body.employeeId === 'string' ? body.employeeId.trim().toUpperCase() : ''
  const contractorId = typeof body.contractorId === 'string' ? body.contractorId.trim() : ''
  const assignedAreaIds = Array.isArray(body.assignedAreas) ? [...new Set(body.assignedAreas)] : []

  if (fullName.length < 2 || fullName.length > 100) return { error: 'Name must be between 2 and 100 characters.' }
  if (!emailPattern.test(email) || email.length > 254) return { error: 'Enter a valid email address.' }
  if (phone && !phonePattern.test(phone)) return { error: 'Enter a valid phone number.' }
  if (employeeId.length > 32) return { error: 'Employee ID must be 32 characters or fewer.' }
  if (!STAFF_ROLES.includes(role)) return { error: 'Choose worker, contractor, or supervisor.' }
  if (assignedAreaIds.some((id) => typeof id !== 'string' || !mongoose.isValidObjectId(id))) {
    return { error: 'One or more assigned campus areas are invalid.' }
  }
  if (role === 'worker' && assignedAreaIds.length) return { error: 'Assign campus areas to contractors, not individual workers.' }
  if (role !== 'worker' && contractorId) return { error: 'Only workers can be assigned to a contractor.' }
  if (contractorId && !mongoose.isValidObjectId(contractorId)) return { error: 'Choose a valid contractor.' }

  return {
    value: {
      fullName,
      email,
      role,
      phone: phone || undefined,
      employeeId: employeeId || undefined,
      contractorId: contractorId || undefined,
      assignedAreaIds,
    },
  }
}
