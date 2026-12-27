import AuditEvent from '../models/AuditEvent.js'

export function recordAuditEvent({ actor, action, resource, task, submission, complaint, details }) {
  const actorId = actor?._id ?? actor
  const actorRole = actor?.role || (actorId ? undefined : 'system')
  return AuditEvent.create({
    actor: actorId,
    actorRole,
    action,
    resource,
    task,
    submission,
    complaint,
    details,
  })
}
