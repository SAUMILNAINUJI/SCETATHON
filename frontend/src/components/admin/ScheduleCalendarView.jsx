import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  HardHat,
  Layers,
  Plus,
  Search,
  UserRound,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import Badge from '../ui/Badge.jsx'
import Button from '../ui/Button.jsx'
import Card from '../ui/Card.jsx'
import Modal from '../ui/Modal.jsx'
import SelectField from '../ui/SelectField.jsx'
import TextField from '../ui/TextField.jsx'
import { api, getApiError } from '../../lib/api.js'

const TIME_SLOTS = [
  { hour: 6, label: '06:00 AM', short: '06:00' },
  { hour: 9, label: '09:00 AM', short: '09:00' },
  { hour: 12, label: '12:00 PM', short: '12:00' },
  { hour: 15, label: '03:00 PM', short: '15:00' },
  { hour: 18, label: '06:00 PM', short: '18:00' },
  { hour: 21, label: '09:00 PM', short: '21:00' },
]

const STATUS_META = {
  completed: { label: 'Completed', tone: 'success', cls: 'tt-completed' },
  'in-progress': { label: 'In progress', tone: 'teal', cls: 'tt-progress' },
  'pending-verification': { label: 'Verify', tone: 'teal', cls: 'tt-verify' },
  're-clean-required': { label: 'Re-clean', tone: 'warning', cls: 'tt-reclean' },
  pending: { label: 'Pending', tone: 'neutral', cls: 'tt-pending' },
  scheduled: { label: 'Scheduled', tone: 'neutral', cls: 'tt-scheduled' },
  overdue: { label: 'Overdue', tone: 'danger', cls: 'tt-overdue' },
  cancelled: { label: 'Cancelled', tone: 'neutral', cls: 'tt-cancelled' },
}

const LEAF_TYPES = new Set(['classroom', 'washroom', 'laboratory', 'facility'])

function startOfWeek(date) {
  const d = new Date(date)
  const day = d.getDay()
  const diff = day === 0 ? -6 : 1 - day // Monday start
  d.setDate(d.getDate() + diff)
  d.setHours(0, 0, 0, 0)
  return d
}

function addDays(date, days) {
  const d = new Date(date)
  d.setDate(d.getDate() + days)
  return d
}

function localDayKey(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function slotIndexForHour(hour) {
  let best = 0
  let bestDiff = Infinity
  TIME_SLOTS.forEach((slot, idx) => {
    const diff = Math.abs(slot.hour - hour)
    if (diff < bestDiff) {
      bestDiff = diff
      best = idx
    }
  })
  return best
}

function toLocalDateTimeInput(date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 16)
}

function getParentId(resource) {
  if (!resource?.parent) return ''
  return typeof resource.parent === 'object' ? resource.parent._id : resource.parent
}

function contractorCovers(contractor, resource, resourcesById) {
  const assignedIds = new Set((contractor.assignedAreas || []).map((area) => area.id || area._id))
  let current = resource
  while (current) {
    if (assignedIds.has(current._id)) return true
    const parentId = getParentId(current)
    current = parentId ? resourcesById.get(parentId) : null
  }
  return false
}

export default function ScheduleCalendarView({ resources, contractors, schedules }) {
  const [blockId, setBlockId] = useState('')
  const [floorId, setFloorId] = useState('')
  const [resourceId, setResourceId] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [searchFocused, setSearchFocused] = useState(false)
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()))
  const [tasks, setTasks] = useState([])
  const [allWorkers, setAllWorkers] = useState([])
  const [loadingTasks, setLoadingTasks] = useState(false)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  // Modals
  const [createSlot, setCreateSlot] = useState(null)
  const [createForm, setCreateForm] = useState({ title: '', scheduledAt: '', contractorId: '', workerId: '' })
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState('')

  const [selectedTask, setSelectedTask] = useState(null)
  const [taskWorkers, setTaskWorkers] = useState([])
  const [assignWorkerId, setAssignWorkerId] = useState('')
  const [assignContractorId, setAssignContractorId] = useState('')
  const [assigning, setAssigning] = useState(false)
  const [assignError, setAssignError] = useState('')

  const resourcesById = useMemo(
    () => new Map(resources.map((r) => [r._id, r])),
    [resources],
  )
  const blocks = useMemo(
    () => resources.filter((r) => r.type === 'block').sort((a, b) => a.name.localeCompare(b.name)),
    [resources],
  )
  const floors = useMemo(
    () => resources
      .filter((r) => r.type === 'floor' && (!blockId || getParentId(r) === blockId))
      .sort((a, b) => a.name.localeCompare(b.name)),
    [resources, blockId],
  )
  const leafResources = useMemo(
    () => resources
      .filter((r) => LEAF_TYPES.has(r.type))
      .sort((a, b) => a.name.localeCompare(b.name)),
    [resources],
  )
  const filteredLeafResources = useMemo(() => {
    if (floorId) return leafResources.filter((r) => getParentId(r) === floorId)
    if (blockId) {
      const floorIds = new Set(floors.map((f) => f._id))
      return leafResources.filter((r) => floorIds.has(getParentId(r)))
    }
    return leafResources
  }, [leafResources, floorId, blockId, floors])

  // Load active workers once for the create-task modal
  useEffect(() => {
    let active = true
    api.get('/admin/staff', { params: { role: 'worker', status: 'active', limit: 100 } })
      .then(({ data }) => { if (active) setAllWorkers(data.staff || []) })
      .catch(() => {})
    return () => { active = false }
  }, [])

  // Default to first block/floor/resource on load
  useEffect(() => {
    if (resourceId || !resources.length) return
    const firstBlock = blocks[0]
    if (firstBlock) {
      setBlockId(firstBlock._id)
      const firstFloor = resources.find((r) => r.type === 'floor' && getParentId(r) === firstBlock._id)
      if (firstFloor) {
        setFloorId(firstFloor._id)
        const firstLeaf = resources.find((r) => LEAF_TYPES.has(r.type) && getParentId(r) === firstFloor._id)
        if (firstLeaf) {
          setResourceId(firstLeaf._id)
          return
        }
      }
    }
    if (leafResources[0]) setResourceId(leafResources[0]._id)
  }, [resources, blocks, leafResources, resourceId])

  const selectedResource = resourceId ? resourcesById.get(resourceId) : null
  const scheduleForResource = useMemo(
    () => schedules.find((s) => s.resource?._id === resourceId) || null,
    [schedules, resourceId],
  )

  const blockSiblingResources = useMemo(() => {
    if (!blockId) return []
    const floorIds = new Set(
      resources.filter((r) => r.type === 'floor' && getParentId(r) === blockId).map((f) => f._id),
    )
    return leafResources.filter((r) => floorIds.has(getParentId(r)))
  }, [blockId, resources, leafResources])

  const resourceChain = useMemo(() => {
    const chain = []
    let current = selectedResource
    while (current) {
      chain.unshift(current)
      const pid = getParentId(current)
      current = pid ? resourcesById.get(pid) : null
    }
    return chain
  }, [selectedResource, resourcesById])

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return []
    return leafResources
      .filter((r) => `${r.name} ${r.resourceId} ${r.type}`.toLowerCase().includes(q))
      .slice(0, 8)
  }, [leafResources, searchQuery])

  const selectResourceAndSyncParents = useCallback((res) => {
    if (!res) return
    setResourceId(res._id)
    const parentFloor = resourcesById.get(getParentId(res))
    if (parentFloor && parentFloor.type === 'floor') {
      setFloorId(parentFloor._id)
      const parentBlock = resourcesById.get(getParentId(parentFloor))
      if (parentBlock && parentBlock.type === 'block') setBlockId(parentBlock._id)
    } else if (parentFloor && parentFloor.type === 'block') {
      setBlockId(parentFloor._id)
      setFloorId('')
    }
    setSearchQuery('')
    setSearchFocused(false)
  }, [resourcesById])

  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart],
  )
  const todayKey = localDayKey(new Date())

  // Fetch tasks for selected resource & week
  useEffect(() => {
    if (!resourceId) {
      setTasks([])
      return undefined
    }
    let active = true
    setLoadingTasks(true)
    setError('')
    const from = new Date(weekStart)
    const to = addDays(weekStart, 7)
    to.setMilliseconds(-1)
    api.get('/tasks', {
      params: {
        resourceId,
        from: from.toISOString(),
        to: to.toISOString(),
        limit: 100,
      },
    })
      .then(({ data }) => { if (active) setTasks(data.tasks || []) })
      .catch((requestError) => { if (active) setError(getApiError(requestError)) })
      .finally(() => { if (active) setLoadingTasks(false) })
    return () => { active = false }
  }, [resourceId, weekStart, reloadKey])

  // Map tasks into [dayKey][slotIndex]
  const gridMap = useMemo(() => {
    const map = new Map()
    tasks.forEach((task) => {
      const dt = new Date(task.scheduledAt)
      const dKey = localDayKey(dt)
      const sIdx = slotIndexForHour(dt.getHours())
      const key = `${dKey}-${sIdx}`
      const bucket = map.get(key) || []
      bucket.push(task)
      map.set(key, bucket)
    })
    map.forEach((bucket) => bucket.sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt)))
    return map
  }, [tasks])

  const eligibleContractors = useMemo(
    () => (selectedResource ? contractors.filter((c) => contractorCovers(c, selectedResource, resourcesById)) : contractors),
    [selectedResource, contractors, resourcesById],
  )

  const createModalWorkers = useMemo(() => {
    if (!createForm.contractorId) return allWorkers
    return allWorkers.filter((w) => w.contractor?.id === createForm.contractorId || w.contractor?._id === createForm.contractorId)
  }, [allWorkers, createForm.contractorId])

  function openCreateSlot(day, slot) {
    if (!selectedResource) return
    const target = new Date(day)
    target.setHours(slot.hour, 0, 0, 0)
    const defaultContractorId = scheduleForResource?.assignedContractor?._id || eligibleContractors[0]?.id || ''
    setCreateError('')
    setCreateSlot({ day, slot })
    setCreateForm({
      title: `${selectedResource.name} cleaning`,
      scheduledAt: toLocalDateTimeInput(target),
      contractorId: defaultContractorId,
      workerId: '',
    })
  }

  async function submitCreateTask(event) {
    event.preventDefault()
    if (!selectedResource) return
    setCreating(true)
    setCreateError('')
    try {
      await api.post('/admin/tasks', {
        resourceId: selectedResource._id,
        title: createForm.title,
        scheduledAt: new Date(createForm.scheduledAt).toISOString(),
        contractorId: createForm.contractorId || undefined,
        workerId: createForm.workerId || undefined,
      })
      toast.success('Cleaning task scheduled.')
      setCreateSlot(null)
      setReloadKey((k) => k + 1)
    } catch (requestError) {
      setCreateError(getApiError(requestError))
    } finally {
      setCreating(false)
    }
  }

  async function openTaskModal(task) {
    setSelectedTask(task)
    setAssignError('')
    setAssignContractorId(task.assignedContractor?._id || '')
    setAssignWorkerId(task.assignedWorker?._id || '')
    setTaskWorkers([])
    if (task.assignedContractor?._id && ['scheduled', 'pending', 're-clean-required'].includes(task.status)) {
      try {
        const { data } = await api.get('/tasks/eligible-workers', { params: { taskId: task.id } })
        setTaskWorkers(data.workers || [])
      } catch {
        setTaskWorkers([])
      }
    }
  }

  async function handleAssignSubmit(event) {
    event.preventDefault()
    if (!selectedTask) return
    setAssigning(true)
    setAssignError('')
    try {
      if (assignContractorId && assignContractorId !== (selectedTask.assignedContractor?._id || '')) {
        await api.patch(`/admin/tasks/${selectedTask.id}/contractor`, { contractorId: assignContractorId })
      }
      if (assignWorkerId && assignWorkerId !== (selectedTask.assignedWorker?._id || '')) {
        await api.patch(`/tasks/${selectedTask.id}/assign-worker`, { workerId: assignWorkerId })
      }
      toast.success('Task assignment updated.')
      setSelectedTask(null)
      setReloadKey((k) => k + 1)
    } catch (requestError) {
      setAssignError(getApiError(requestError))
    } finally {
      setAssigning(false)
    }
  }

  const weekLabel = `${weekDays[0].toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – ${weekDays[6].toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`

  const weekStats = useMemo(() => {
    const completed = tasks.filter((t) => t.status === 'completed').length
    const overdue = tasks.filter((t) => t.isOverdue).length
    const unassigned = tasks.filter((t) => !t.assignedWorker && t.status !== 'completed' && t.status !== 'cancelled').length
    return { total: tasks.length, completed, overdue, unassigned }
  }, [tasks])

  return (
    <div className="schedule-calendar-wrap">
      <Card className="cal-filter-card">
        <div className="cal-filter-grid">
          <SelectField
            label="Block"
            value={blockId}
            onChange={(e) => {
              const nextBlock = e.target.value
              setBlockId(nextBlock)
              setFloorId('')
              const blockFloors = resources.filter((r) => r.type === 'floor' && getParentId(r) === nextBlock)
              const floorIds = new Set(blockFloors.map((f) => f._id))
              const firstLeaf = leafResources.find((r) => !nextBlock || floorIds.has(getParentId(r)))
              if (firstLeaf) setResourceId(firstLeaf._id)
            }}
          >
            <option value="">All blocks</option>
            {blocks.map((b) => <option key={b._id} value={b._id}>{b.name}</option>)}
          </SelectField>

          <SelectField
            label="Floor"
            value={floorId}
            onChange={(e) => {
              const nextFloor = e.target.value
              setFloorId(nextFloor)
              if (nextFloor) {
                const firstLeaf = leafResources.find((r) => getParentId(r) === nextFloor)
                if (firstLeaf) setResourceId(firstLeaf._id)
              }
            }}
          >
            <option value="">All floors</option>
            {floors.map((f) => <option key={f._id} value={f._id}>{f.name}</option>)}
          </SelectField>

          <SelectField
            label="Resource"
            value={resourceId}
            onChange={(e) => setResourceId(e.target.value)}
          >
            <option value="">Select resource</option>
            {filteredLeafResources.map((r) => (
              <option key={r._id} value={r._id}>{r.name} · {r.resourceId}</option>
            ))}
          </SelectField>

          <div className="cal-direct-search field">
            <span className="field-label">Direct search</span>
            <div className="cal-search-box">
              <Search size={15} />
              <input
                type="text"
                placeholder="Find room, washroom, ID…"
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button type="button" aria-label="Clear search" onClick={() => setSearchQuery('')}>
                  <X size={13} />
                </button>
              )}
              {searchFocused && searchQuery.trim() && (
                <div className="cal-search-dropdown">
                  {searchMatches.length ? searchMatches.map((item) => (
                    <button
                      key={item._id}
                      type="button"
                      onMouseDown={() => selectResourceAndSyncParents(item)}
                    >
                      <b>{item.name}</b>
                      <small>{item.resourceId} · {item.type}</small>
                    </button>
                  )) : (
                    <p className="cal-search-empty">No matching resources.</p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {blockSiblingResources.length > 1 && (
          <div className="cal-sibling-strip">
            <span className="cal-sibling-label"><Layers size={13} /> In this block:</span>
            <div className="cal-sibling-chips">
              {blockSiblingResources.map((res) => (
                <button
                  key={res._id}
                  type="button"
                  className={`cal-sibling-chip ${res._id === resourceId ? 'cal-sibling-chip-active' : ''}`}
                  onClick={() => selectResourceAndSyncParents(res)}
                >
                  {res.name}
                </button>
              ))}
            </div>
          </div>
        )}
      </Card>

      {selectedResource && (
        <div className="cal-resource-banner">
          <div className="cal-resource-identity">
            <span className="cal-resource-badge-icon"><Building2 size={18} /></span>
            <div>
              <div className="cal-breadcrumb">
                {resourceChain.slice(0, -1).map((node) => (
                  <span key={node._id}>{node.name} / </span>
                ))}
              </div>
              <h2>{selectedResource.name}</h2>
              <small>
                {selectedResource.resourceId} · {selectedResource.type}
                {scheduleForResource?.assignedContractor?.fullName ? ` · Contractor: ${scheduleForResource.assignedContractor.fullName}` : ''}
              </small>
            </div>
          </div>
          <div className="cal-week-mini-stats">
            <div><small>Week tasks</small><b>{weekStats.total}</b></div>
            <div><small>Done</small><b className="cal-stat-green">{weekStats.completed}</b></div>
            <div><small>Overdue</small><b className={weekStats.overdue ? 'cal-stat-red' : ''}>{weekStats.overdue}</b></div>
            <div><small>Unassigned</small><b className={weekStats.unassigned ? 'cal-stat-amber' : ''}>{weekStats.unassigned}</b></div>
          </div>
        </div>
      )}

      <Card className="cal-timetable-card">
        <div className="cal-toolbar">
          <div className="cal-week-nav">
            <Button variant="outline" size="sm" onClick={() => setWeekStart((w) => addDays(w, -7))} aria-label="Previous week">
              <ChevronLeft size={15} />
            </Button>
            <strong>{weekLabel}</strong>
            <Button variant="outline" size="sm" onClick={() => setWeekStart((w) => addDays(w, 7))} aria-label="Next week">
              <ChevronRight size={15} />
            </Button>
            <Button variant="outline" size="sm" onClick={() => setWeekStart(startOfWeek(new Date()))}>
              Today
            </Button>
          </div>
          <div className="cal-legend">
            <span><i className="tt-dot tt-dot-completed" /> Done</span>
            <span><i className="tt-dot tt-dot-progress" /> In progress</span>
            <span><i className="tt-dot tt-dot-scheduled" /> Scheduled</span>
            <span><i className="tt-dot tt-dot-overdue" /> Overdue</span>
          </div>
        </div>

        {error && <div className="auth-error" role="alert">{error}</div>}

        {!selectedResource ? (
          <div className="table-state">Select a resource above to view its weekly cleaning timetable.</div>
        ) : (
          <div className="cal-grid-scroll">
            <div className="cal-timetable">
              <div className="cal-corner-cell"><Clock3 size={14} /> Time</div>
              {weekDays.map((day) => {
                const key = localDayKey(day)
                const isToday = key === todayKey
                return (
                  <div key={key} className={`cal-day-head ${isToday ? 'cal-day-today' : ''}`}>
                    <span>{day.toLocaleDateString(undefined, { weekday: 'short' })}</span>
                    <b>{day.getDate()}</b>
                  </div>
                )
              })}

              {TIME_SLOTS.map((slot, slotIdx) => (
                <div className="cal-row-group" key={slot.hour}>
                  <div className="cal-time-cell">
                    <b>{slot.short}</b>
                    <small>{slot.hour < 12 ? 'AM' : 'PM'}</small>
                  </div>
                  {weekDays.map((day) => {
                    const dKey = localDayKey(day)
                    const cellTasks = gridMap.get(`${dKey}-${slotIdx}`) || []
                    const isToday = dKey === todayKey
                    return (
                      <div key={`${dKey}-${slotIdx}`} className={`cal-slot-cell ${isToday ? 'cal-slot-today' : ''}`}>
                        {cellTasks.map((task) => {
                          const statusKey = task.isOverdue ? 'overdue' : task.status
                          const meta = STATUS_META[statusKey] || STATUS_META.scheduled
                          const timeText = new Date(task.scheduledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                          return (
                            <button
                              key={task.id}
                              type="button"
                              className={`tt-task-card ${meta.cls}`}
                              onClick={() => openTaskModal(task)}
                            >
                              <div className="tt-task-top">
                                <span className="tt-task-time">{timeText}</span>
                                <span className="tt-task-status">{meta.label}</span>
                              </div>
                              <strong className="tt-task-title">{task.title}</strong>
                              <span className={`tt-task-worker ${!task.assignedWorker ? 'tt-unassigned' : ''}`}>
                                <UserRound size={11} />
                                {task.assignedWorker?.fullName || 'Unassigned'}
                              </span>
                            </button>
                          )
                        })}
                        <button
                          type="button"
                          className={`cal-add-slot-btn ${cellTasks.length > 0 ? 'cal-add-slot-compact' : ''}`}
                          onClick={() => openCreateSlot(day, slot)}
                          title={`Schedule cleaning on ${day.toLocaleDateString()} at ${slot.label}`}
                        >
                          <Plus size={13} /> {cellTasks.length ? 'Add' : 'Add task'}
                        </button>
                      </div>
                    )
                  })}
                </div>
              ))}
            </div>
            {loadingTasks && <div className="cal-loading-overlay" role="status">Updating timetable…</div>}
          </div>
        )}
      </Card>

      {/* Create Task Slot Modal */}
      <Modal
        open={Boolean(createSlot)}
        onClose={() => setCreateSlot(null)}
        title="Schedule cleaning task"
        className="admin-modal"
      >
        <form className="admin-modal-form" onSubmit={submitCreateTask}>
          <div className="schedule-resource-summary">
            <CalendarClock size={17} />
            <span>
              <b>{selectedResource?.name}</b>
              <small>{selectedResource?.resourceId} · {createSlot?.slot?.label}</small>
            </span>
          </div>
          <TextField
            label="Task title"
            value={createForm.title}
            onChange={(e) => setCreateForm((f) => ({ ...f, title: e.target.value }))}
            minLength={2}
            maxLength={160}
            required
          />
          <TextField
            label="Date & time"
            type="datetime-local"
            value={createForm.scheduledAt}
            onChange={(e) => setCreateForm((f) => ({ ...f, scheduledAt: e.target.value }))}
            required
          />
          <SelectField
            label="Contractor"
            value={createForm.contractorId}
            onChange={(e) => setCreateForm((f) => ({ ...f, contractorId: e.target.value, workerId: '' }))}
          >
            <option value="">No contractor selected</option>
            {eligibleContractors.map((c) => (
              <option key={c.id} value={c.id}>{c.fullName}</option>
            ))}
          </SelectField>
          <SelectField
            label="Assign worker (optional)"
            value={createForm.workerId}
            onChange={(e) => setCreateForm((f) => ({ ...f, workerId: e.target.value }))}
          >
            <option value="">Leave unassigned</option>
            {createModalWorkers.map((w) => (
              <option key={w.id} value={w.id}>{w.fullName}{w.employeeId ? ` · ${w.employeeId}` : ''}</option>
            ))}
          </SelectField>
          {createError && <div className="auth-error" role="alert">{createError}</div>}
          <div className="modal-actions">
            <Button type="button" variant="outline" onClick={() => setCreateSlot(null)} disabled={creating}>Cancel</Button>
            <Button type="submit" disabled={creating}>{creating ? 'Scheduling…' : 'Create task'}</Button>
          </div>
        </form>
      </Modal>

      {/* Task Details / Assign Worker Modal */}
      <Modal
        open={Boolean(selectedTask)}
        onClose={() => setSelectedTask(null)}
        title="Task details & assignment"
        className="admin-modal"
      >
        {selectedTask && (
          <form className="admin-modal-form" onSubmit={handleAssignSubmit}>
            <div className="cal-task-detail-head">
              <div>
                <b>{selectedTask.title}</b>
                <small>{selectedTask.resource?.name} · {new Date(selectedTask.scheduledAt).toLocaleString()}</small>
              </div>
              <Badge tone={(STATUS_META[selectedTask.isOverdue ? 'overdue' : selectedTask.status] || STATUS_META.scheduled).tone} dot>
                {(STATUS_META[selectedTask.isOverdue ? 'overdue' : selectedTask.status] || STATUS_META.scheduled).label}
              </Badge>
            </div>

            {['scheduled', 'pending', 're-clean-required'].includes(selectedTask.status) ? (
              <>
                <SelectField
                  label="Assigned contractor"
                  value={assignContractorId}
                  onChange={async (e) => {
                    const nextC = e.target.value
                    setAssignContractorId(nextC)
                    setAssignWorkerId('')
                    setTaskWorkers(allWorkers.filter((w) => w.contractor?.id === nextC || w.contractor?._id === nextC))
                  }}
                >
                  <option value="">Select contractor</option>
                  {eligibleContractors.map((c) => <option key={c.id} value={c.id}>{c.fullName}</option>)}
                </SelectField>
                <SelectField
                  label="Assigned worker"
                  value={assignWorkerId}
                  onChange={(e) => setAssignWorkerId(e.target.value)}
                >
                  <option value="">Select worker</option>
                  {(taskWorkers.length ? taskWorkers : allWorkers.filter((w) => !assignContractorId || w.contractor?.id === assignContractorId)).map((w) => (
                    <option key={w._id || w.id} value={w._id || w.id}>{w.fullName}</option>
                  ))}
                </SelectField>
                {assignError && <div className="auth-error" role="alert">{assignError}</div>}
                <div className="modal-actions">
                  <Button type="button" variant="outline" onClick={() => setSelectedTask(null)} disabled={assigning}>Close</Button>
                  <Button type="submit" disabled={assigning}>{assigning ? 'Saving…' : 'Save assignment'}</Button>
                </div>
              </>
            ) : (
              <>
                <div className="cal-task-readonly">
                  <span><HardHat size={14} /> Contractor: <b>{selectedTask.assignedContractor?.fullName || 'Unassigned'}</b></span>
                  <span><UserRound size={14} /> Worker: <b>{selectedTask.assignedWorker?.fullName || 'Unassigned'}</b></span>
                  {selectedTask.completedAt && (
                    <span><CheckCircle2 size={14} /> Completed: <b>{new Date(selectedTask.completedAt).toLocaleString()}</b></span>
                  )}
                </div>
                <div className="modal-actions">
                  <Button type="button" variant="outline" onClick={() => setSelectedTask(null)}>Close</Button>
                </div>
              </>
            )}
          </form>
        )}
      </Modal>
    </div>
  )
}
