import CampusResource from '../models/CampusResource.js'
import User from '../models/User.js'

export async function supervisorResourceIds(user) {
  if (user.role !== 'supervisor') return null
  const supervisor = await User.findById(user._id).select('assignedAreas').lean()
  const roots = (supervisor?.assignedAreas || []).map((id) => id.toString())
  if (!roots.length) return null

  const included = new Set(roots)
  let frontier = roots
  while (frontier.length) {
    const children = await CampusResource.find({ parent: { $in: frontier } }).select('_id').lean()
    frontier = children.map(({ _id }) => _id.toString()).filter((id) => !included.has(id))
    frontier.forEach((id) => included.add(id))
  }
  return [...included]
}

export async function supervisorCanAccessResource(user, resourceId) {
  const scopedIds = await supervisorResourceIds(user)
  return scopedIds === null || scopedIds.includes(resourceId?.toString())
}
