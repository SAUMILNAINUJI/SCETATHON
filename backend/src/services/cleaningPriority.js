const MAX_COMPLAINTS_FOR_PRIORITY = 3
const MAX_DELAY_HOURS = 48
const HOUR_MS = 60 * 60 * 1000

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

export function calculateCleaningPriority({ usageScore = 50, complaintCount = 0, scheduledAt, now = new Date() }) {
  const usage = clamp(Number(usageScore) || 0, 0, 100) * 0.4
  const complaints = clamp(Number(complaintCount) || 0, 0, MAX_COMPLAINTS_FOR_PRIORITY) / MAX_COMPLAINTS_FOR_PRIORITY * 35
  const delayHours = scheduledAt ? Math.max(0, (now.getTime() - new Date(scheduledAt).getTime()) / HOUR_MS) : 0
  const delay = clamp(delayHours / MAX_DELAY_HOURS, 0, 1) * 25

  return {
    priorityScore: Math.round(usage + complaints + delay),
    priorityFactors: {
      usage: Math.round(usage * 10) / 10,
      complaints: Math.round(complaints * 10) / 10,
      delay: Math.round(delay * 10) / 10,
    },
  }
}
