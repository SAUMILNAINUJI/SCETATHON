import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Plus,
  RefreshCw,
} from 'lucide-react'
import { api, getApiError } from '../../lib/api.js'

const SLOTS = [
  { hour: 7, label: '07:00 AM' },
  { hour: 9, label: '09:00 AM' },
  { hour: 11, label: '11:00 AM' },
  { hour: 13, label: '01:00 PM' },
  { hour: 15, label: '03:00 PM' },
  { hour: 17, label: '05:00 PM' },
  { hour: 19, label: '07:00 PM' },
]

function startOfDay(date) {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  return d
}

function addDays(date, count) {
  const d = new Date(date)
  d.setDate(d.getDate() + count)
  return d
}

function dayKey(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function nearestSlotHour(hour) {
  let best = SLOTS[0].hour
  let diff = Infinity
  for (const slot of SLOTS) {
    const d = Math.abs(slot.hour - hour)
    if (d < diff) {
      diff = d
      best = slot.hour
    }
  }
  return best
}

function slotStatusClass(status) {
  if (status === 'completed') return 'css-tt-done'
  if (status === 'in-progress') return 'css-tt-progress'
  if (status === 'pending-verification') return 'css-tt-verify'
  if (status === 're-clean-required') return 'css-tt-reclean'
  return 'css-tt-booked'
}

export default function ComplaintSlotSheet({
  resourceId,
  resourceName,
  complaintId,
  selectedSlot,
  onSelectSlot,
}) {
  const [rangeStart, setRangeStart] = useState(() => startOfDay(new Date()))
  const [tasks, setTasks] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(rangeStart, i)),
    [rangeStart],
  )

  const loadSchedule = useCallback(async () => {
    if (!resourceId) return
    setLoading(true)
    setError('')
    try {
      const from = new Date(rangeStart)
      from.setHours(0, 0, 0, 0)
      const to = addDays(from, 7)
      to.setMilliseconds(-1)
      const { data } = await api.get('/tasks', {
        params: {
          resourceId,
          from: from.toISOString(),
          to: to.toISOString(),
          limit: 100,
        },
      })
      setTasks(data.tasks || [])
    } catch (requestError) {
      setError(getApiError(requestError))
    } finally {
      setLoading(false)
    }
  }, [resourceId, rangeStart])

  useEffect(() => {
    loadSchedule()
  }, [loadSchedule])

  const tasksByCell = useMemo(() => {
    const map = new Map()
    for (const task of tasks) {
      if (!task.scheduledAt) continue
      const dt = new Date(task.scheduledAt)
      const key = `${dayKey(dt)}|${nearestSlotHour(dt.getHours())}`
      if (!map.has(key)) map.set(key, [])
      map.get(key).push(task)
    }
    return map
  }, [tasks])

  const selectedKey = useMemo(() => {
    if (!selectedSlot) return ''
    const dt = new Date(selectedSlot)
    if (Number.isNaN(dt.getTime())) return ''
    return `${dayKey(dt)}|${nearestSlotHour(dt.getHours())}`
  }, [selectedSlot])

  const todayStr = dayKey(new Date())
  const now = Date.now()

  function handlePickSlot(dayDate, hour) {
    const dt = new Date(dayDate)
    dt.setHours(hour, 0, 0, 0)
    onSelectSlot(dt.toISOString())
  }

  return (
    <div className="css-sheet">
      <div className="css-sheet-head">
        <div className="css-sheet-title">
          <span className="css-sheet-icon"><CalendarClock size={16} /></span>
          <div>
            <b>Cleaning Schedule Time Table</b>
            <small>{resourceName || 'Selected resource'} · Click an available time slot to assign</small>
          </div>
        </div>
        <div className="css-sheet-nav">
          <button
            type="button"
            className="css-nav-btn"
            aria-label="Previous week"
            onClick={() => setRangeStart((d) => addDays(d, -7))}
          >
            <ChevronLeft size={15} />
          </button>
          <button
            type="button"
            className="css-nav-btn css-today-btn"
            onClick={() => setRangeStart(startOfDay(new Date()))}
          >
            Today
          </button>
          <button
            type="button"
            className="css-nav-btn"
            aria-label="Next week"
            onClick={() => setRangeStart((d) => addDays(d, 7))}
          >
            <ChevronRight size={15} />
          </button>
          <button
            type="button"
            className="css-nav-btn"
            aria-label="Refresh timetable"
            disabled={loading}
            onClick={loadSchedule}
          >
            <RefreshCw size={14} className={loading ? 'analytics-spin' : ''} />
          </button>
        </div>
      </div>

      {error && <div className="auth-error" role="alert">{error}</div>}

      <div className="css-sheet-legend">
        <span><i className="css-leg-dot css-leg-free" /> Available</span>
        <span><i className="css-leg-dot css-leg-selected" /> Selected for this complaint</span>
        <span><i className="css-leg-dot css-leg-booked" /> Scheduled task</span>
        <span><i className="css-leg-dot css-leg-done" /> Completed</span>
      </div>

      <div className="css-table-scroll">
        <table className="css-table">
          <thead>
            <tr>
              <th className="css-time-col"><Clock3 size={12} /> Time</th>
              {days.map((day) => {
                const key = dayKey(day)
                const isToday = key === todayStr
                return (
                  <th key={key} className={isToday ? 'css-day-today' : ''}>
                    <span className="css-day-name">{day.toLocaleDateString(undefined, { weekday: 'short' })}</span>
                    <strong className="css-day-num">{day.getDate()} {day.toLocaleDateString(undefined, { month: 'short' })}</strong>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {SLOTS.map((slot) => (
              <tr key={slot.hour}>
                <td className="css-time-col">{slot.label}</td>
                {days.map((day) => {
                  const key = `${dayKey(day)}|${slot.hour}`
                  const cellTasks = tasksByCell.get(key) || []
                  const isSelected = selectedKey === key
                  const slotDate = new Date(day)
                  slotDate.setHours(slot.hour, 0, 0, 0)
                  const isPast = slotDate.getTime() < now - 45 * 60 * 1000
                  const sameComplaintTask = cellTasks.find((t) => t.complaint && (t.complaint._id === complaintId || t.complaint === complaintId))

                  return (
                    <td key={key} className={`css-cell ${isSelected ? 'css-cell-selected' : ''}`}>
                      {isSelected ? (
                        <button
                          type="button"
                          className="css-slot-picked"
                          onClick={() => onSelectSlot('')}
                          title="Click to unselect this slot"
                        >
                          <Check size={12} />
                          <span>Assigned</span>
                          <small>{slot.label}</small>
                        </button>
                      ) : cellTasks.length > 0 ? (
                        <div className="css-booked-stack">
                          {cellTasks.slice(0, 2).map((task) => (
                            <div
                              key={task._id}
                              className={`css-booked-chip ${slotStatusClass(task.status)} ${sameComplaintTask?._id === task._id ? 'css-booked-self' : ''}`}
                              title={`${task.title} · ${task.status}`}
                            >
                              <b>{sameComplaintTask?._id === task._id ? 'This issue' : task.assignedWorker?.fullName || task.assignedContractor?.fullName || 'Scheduled'}</b>
                              <small>{task.status.replaceAll('-', ' ')}</small>
                            </div>
                          ))}
                          {!isPast && (
                            <button
                              type="button"
                              className="css-add-mini"
                              onClick={() => handlePickSlot(day, slot.hour)}
                              title="Schedule this complaint in the same time slot"
                            >
                              <Plus size={10} /> Add
                            </button>
                          )}
                        </div>
                      ) : isPast ? (
                        <span className="css-slot-past">—</span>
                      ) : (
                        <button
                          type="button"
                          className="css-slot-free"
                          onClick={() => handlePickSlot(day, slot.hour)}
                        >
                          <Plus size={12} /> Assign
                        </button>
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selectedSlot && (
        <div className="css-selected-summary">
          <div>
            <Check size={14} />
            <span>
              Selected time slot:{' '}
              <b>
                {new Date(selectedSlot).toLocaleString(undefined, {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </b>
            </span>
          </div>
          <button type="button" onClick={() => onSelectSlot('')}>Clear</button>
        </div>
      )}
    </div>
  )
}
