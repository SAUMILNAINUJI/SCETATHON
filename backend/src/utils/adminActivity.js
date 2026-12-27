import AdminActivity from '../models/AdminActivity.js'

export function recordAdminActivity({ actor, action, description, targetType, targetId }) {
  return AdminActivity.create({ actor: actor?._id ?? actor, action, description, targetType, targetId })
}
