import CampusResource from '../models/CampusResource.js'
import User from '../models/User.js'

export async function contractorCoversResource(contractorId, resourceId) {
  const [contractor, firstResource] = await Promise.all([
    User.findOne({ _id: contractorId, role: 'contractor', status: 'active' }).select('assignedAreas'),
    CampusResource.findById(resourceId).select('parent'),
  ])
  if (!contractor || !firstResource) return false

  const assigned = new Set(contractor.assignedAreas.map((areaId) => areaId.toString()))
  let resource = firstResource
  while (resource) {
    if (assigned.has(resource._id.toString())) return true
    resource = resource.parent
      ? await CampusResource.findById(resource.parent).select('parent')
      : null
  }
  return false
}
