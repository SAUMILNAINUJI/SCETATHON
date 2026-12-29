import { useEffect, useMemo, useState } from 'react'
import { CalendarClock, CalendarDays, Edit3, List, Play, Plus, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import Modal from '../components/ui/Modal.jsx'
import SelectField from '../components/ui/SelectField.jsx'
import TextField from '../components/ui/TextField.jsx'
import ScheduleCalendarView from '../components/admin/ScheduleCalendarView.jsx'
import { api, getApiError } from '../lib/api.js'

const frequencyOptions = [
  ['multiple-daily', 'Multiple times daily'],
  ['daily', 'Daily'],
  ['twice-weekly', 'Twice weekly'],
  ['weekly', 'Weekly'],
  ['fortnightly', 'Fortnightly (14 days)'],
  ['monthly', 'Monthly (30 days)'],
  ['custom', 'Custom interval'],
]
const weekdayOptions = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const frequencyLabels = Object.fromEntries(frequencyOptions)
const resourceTypes = { building: 'Building', block: 'Block', floor: 'Floor', classroom: 'Classroom', washroom: 'Washroom', laboratory: 'Laboratory', facility: 'Facility' }

function localDateTimeValue(date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 16)
}

function defaultStartAt() {
  const date = new Date()
  date.setDate(date.getDate() + 1)
  date.setHours(6, 0, 0, 0)
  return localDateTimeValue(date)
}

function initialWeekdays(frequency, startAt) {
  if (!['weekly', 'twice-weekly'].includes(frequency)) return []
  const startDay = new Date(startAt).getUTCDay()
  return frequency === 'twice-weekly' ? [startDay, (startDay + 3) % 7] : [startDay]
}

function contractorCovers(contractor, resource, resourcesById) {
  const assignedIds = new Set((contractor.assignedAreas || []).map((area) => area.id || area._id))
  let current = resource
  while (current) {
    if (assignedIds.has(current._id)) return true
    const parentId = typeof current.parent === 'object' ? current.parent?._id : current.parent
    current = parentId ? resourcesById.get(parentId) : null
  }
  return false
}

function ScheduleForm({ open, onClose, schedule, resources, contractors, onSaved }) {
  const [form, setForm] = useState(emptyForm())
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const resourcesById = useMemo(() => new Map(resources.map((resource) => [resource._id, resource])), [resources])
  const selectedResource = resourcesById.get(form.resourceId)
  const availableContractors = useMemo(
    () => contractors.filter((contractor) => selectedResource && contractorCovers(contractor, selectedResource, resourcesById)),
    [contractors, resourcesById, selectedResource],
  )

  useEffect(() => {
    setError('')
    if (schedule) {
      setForm({
        resourceId: schedule.resource?._id || '',
        cleaningFrequency: schedule.resource?.cleaningFrequency || 'daily',
        customFrequencyDays: schedule.resource?.customFrequencyDays || '',
        startAt: localDateTimeValue(new Date(schedule.startAt)),
        daysOfWeek: schedule.daysOfWeek || [],
        contractorId: schedule.assignedContractor?._id || '',
        enabled: schedule.enabled,
      })
    } else {
      const startAt = defaultStartAt()
      setForm({ ...emptyForm(), startAt, daysOfWeek: [] })
    }
  }, [schedule, open])

  function updateField(event) {
    const { name, value, checked, type } = event.target
    if (name === 'cleaningFrequency') {
      setForm((current) => ({ ...current, cleaningFrequency: value, daysOfWeek: initialWeekdays(value, current.startAt) }))
    } else if (name === 'startAt') {
      setForm((current) => ({ ...current, startAt: value, daysOfWeek: initialWeekdays(current.cleaningFrequency, value) }))
    } else {
      setForm((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }))
    }
  }

  function toggleWeekday(day) {
    setForm((current) => ({
      ...current,
      daysOfWeek: current.daysOfWeek.includes(day)
        ? current.daysOfWeek.filter((value) => value !== day)
        : [...current.daysOfWeek, day].sort((a, b) => a - b),
    }))
  }

  async function submit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await api.put('/admin/schedules', {
        resourceId: form.resourceId,
        cleaningFrequency: form.cleaningFrequency,
        customFrequencyDays: form.cleaningFrequency === 'custom' ? Number(form.customFrequencyDays) : undefined,
        startAt: new Date(form.startAt).toISOString(),
        daysOfWeek: form.daysOfWeek,
        contractorId: form.contractorId,
        enabled: form.enabled,
      })
      toast.success(schedule ? 'Cleaning schedule updated.' : 'Cleaning schedule created.')
      onSaved()
      onClose()
    } catch (requestError) {
      const message = getApiError(requestError)
      setError(message)
      toast.error(message)
    } finally {
      setSaving(false)
    }
  }

  const needsWeekdays = ['weekly', 'twice-weekly'].includes(form.cleaningFrequency)
  return (
    <Modal open={open} onClose={onClose} title={schedule ? 'Edit cleaning schedule' : 'Create cleaning schedule'} className="admin-modal">
      <form className="admin-modal-form" onSubmit={submit}>
        {!schedule && <SelectField label="Campus resource" name="resourceId" value={form.resourceId} onChange={updateField} required>
          <option value="">Select a resource</option>
          {resources.map((resource) => <option value={resource._id} key={resource._id}>{resource.name} · {resource.resourceId} · {resourceTypes[resource.type]}</option>)}
        </SelectField>}
        {schedule && <div className="schedule-resource-summary"><CalendarClock size={17} /><span><b>{schedule.resource?.name}</b><small>{schedule.resource?.resourceId} · {resourceTypes[schedule.resource?.type]}</small></span></div>}
        <SelectField label="Cleaning frequency" name="cleaningFrequency" value={form.cleaningFrequency} onChange={updateField} required>
          {frequencyOptions.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
        </SelectField>
        {form.cleaningFrequency === 'custom' && <TextField label="Repeat every (days)" name="customFrequencyDays" type="number" min="1" max="365" value={form.customFrequencyDays} onChange={updateField} required />}
        <TextField label="First cleaning date and time" name="startAt" type="datetime-local" value={form.startAt} onChange={updateField} required />
        {needsWeekdays && <fieldset className="schedule-weekday-fieldset">
          <legend>{form.cleaningFrequency === 'weekly' ? 'Cleaning day' : 'Cleaning days'}</legend>
          <div className="schedule-weekday-list">{weekdayOptions.map((day, index) => <label key={day}><input type="checkbox" checked={form.daysOfWeek.includes(index)} onChange={() => toggleWeekday(index)} /><span>{day}</span></label>)}</div>
          <small>{form.cleaningFrequency === 'weekly' ? 'Choose exactly one weekday.' : 'Choose exactly two weekdays.'}</small>
        </fieldset>}
        <SelectField label="Assigned contractor" name="contractorId" value={form.contractorId} onChange={updateField} required>
          <option value="">Select a contractor assigned to this area</option>
          {availableContractors.map((contractor) => <option value={contractor.id} key={contractor.id}>{contractor.fullName} · {contractor.email}</option>)}
        </SelectField>
        {!availableContractors.length && selectedResource && <p className="schedule-assignment-hint">No active contractor is assigned to this resource or one of its parent areas. Assign a campus area to a contractor before scheduling.</p>}
        <label className="schedule-enable-toggle"><input type="checkbox" name="enabled" checked={form.enabled} onChange={updateField} /><span><b>Schedule enabled</b><small>Active schedules generate tasks automatically.</small></span></label>
        {error && <div className="auth-error" role="alert">{error}</div>}
        <div className="modal-actions"><Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button><Button type="submit" disabled={saving || !availableContractors.length}>{saving ? 'Saving…' : schedule ? 'Save schedule' : 'Create schedule'}</Button></div>
      </form>
    </Modal>
  )
}

function emptyForm() {
  return { resourceId: '', cleaningFrequency: 'daily', customFrequencyDays: '', startAt: '', daysOfWeek: [], contractorId: '', enabled: true }
}

export default function AdminSchedulesPage() {
  const [resources, setResources] = useState([])
  const [contractors, setContractors] = useState([])
  const [schedules, setSchedules] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [editorOpen, setEditorOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [generating, setGenerating] = useState(false)
  const [viewMode, setViewMode] = useState('list') // 'list' | 'calendar'

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    Promise.all([
      api.get('/admin/resources/tree'),
      api.get('/admin/staff', { params: { role: 'contractor', status: 'active', limit: 100 } }),
      api.get('/admin/schedules'),
    ])
      .then(([resourceResponse, contractorResponse, scheduleResponse]) => {
        if (!active) return
        setResources(resourceResponse.data.resources)
        setContractors(contractorResponse.data.staff)
        setSchedules(scheduleResponse.data.schedules)
      })
      .catch((requestError) => { if (active) setError(getApiError(requestError)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [refreshKey])

  const configuredIds = useMemo(() => new Set(schedules.map((schedule) => schedule.resource?._id)), [schedules])
  const unscheduledResources = resources.filter((resource) => !configuredIds.has(resource._id))

  function refresh() {
    setRefreshKey((key) => key + 1)
  }

  function openEditor(schedule = null) {
    setEditing(schedule)
    setEditorOpen(true)
  }

  async function generateTasks() {
    setGenerating(true)
    try {
      const { data } = await api.post('/admin/schedules/generate')
      toast.success(`${data.result.generated} task${data.result.generated === 1 ? '' : 's'} generated for the next ${data.result.horizonDays} days.`)
    } catch (requestError) {
      toast.error(getApiError(requestError))
    } finally {
      setGenerating(false)
    }
  }

  return (
    <div className="admin-management-page">
      <div className="dashboard-welcome">
        <div><h1>Cleaning schedules</h1></div>
        <div className="schedule-header-actions">
          <div className="analytics-toggle" role="group" aria-label="Schedule view">
            <button
              type="button"
              className={viewMode === 'list' ? 'analytics-toggle-active' : ''}
              onClick={() => setViewMode('list')}
            >
              <List size={14} /> List
            </button>
            <button
              type="button"
              className={viewMode === 'calendar' ? 'analytics-toggle-active' : ''}
              onClick={() => setViewMode('calendar')}
            >
              <CalendarDays size={14} /> Calendar view
            </button>
          </div>
          <Button variant="outline" onClick={generateTasks} disabled={generating}><Play size={15} />{generating ? 'Generating…' : 'Generate tasks'}</Button>
          <Button onClick={() => openEditor()} disabled={!unscheduledResources.length}><Plus size={16} /> Add schedule</Button>
        </div>
      </div>
      {error && <div className="auth-error admin-inline-error" role="alert">{error}<button type="button" onClick={refresh}>Retry</button></div>}
      {viewMode === 'calendar' ? (
        <ScheduleCalendarView
          resources={resources}
          contractors={contractors}
          schedules={schedules}
        />
      ) : (
      <Card className="admin-list-card">
        <div className="account-list-heading"><div><h2>Recurring schedules</h2><p>{schedules.length} configured · {unscheduledResources.length} resources without a schedule</p></div><Button variant="outline" size="sm" onClick={refresh} disabled={loading}><RefreshCw size={13} /> Refresh</Button></div>
        {loading ? <div className="table-state" role="status">Loading cleaning schedules…</div> : (
          <div className="account-table-wrap admin-table-wrap schedule-table-wrap">
            <table className="account-table admin-data-table">
              <thead><tr><th scope="col">Resource</th><th scope="col">Frequency</th><th scope="col">First run / weekdays</th><th scope="col">Contractor</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead>
              <tbody>
                {schedules.map((schedule) => (
                  <tr key={schedule._id}>
                    <td><div className="account-identity"><span className="resource-avatar"><CalendarClock size={15} /></span><span><b>{schedule.resource?.name || 'Removed resource'}</b><small>{schedule.resource?.resourceId} · {resourceTypes[schedule.resource?.type]}</small></span></div></td>
                    <td>{frequencyLabels[schedule.resource?.cleaningFrequency] || schedule.resource?.cleaningFrequency}{schedule.resource?.customFrequencyDays ? <small className="frequency-custom">Every {schedule.resource.customFrequencyDays} days</small> : null}</td>
                    <td>{new Date(schedule.startAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}{schedule.daysOfWeek.length ? <small className="frequency-custom">{schedule.daysOfWeek.map((day) => weekdayOptions[day]).join(', ')}</small> : null}</td>
                    <td>{schedule.assignedContractor?.fullName || 'Unavailable contractor'}</td>
                    <td><Badge tone={schedule.enabled && schedule.assignedContractor?.status === 'active' ? 'success' : 'warning'} dot>{schedule.enabled ? schedule.assignedContractor?.status === 'active' ? 'Enabled' : 'Contractor inactive' : 'Paused'}</Badge></td>
                    <td><Button size="sm" variant="outline" onClick={() => openEditor(schedule)}><Edit3 size={13} /> Edit</Button></td>
                  </tr>
                ))}
                {!schedules.length && <tr><td className="account-empty" colSpan="6">No schedules yet. Configure a recurring schedule for a campus resource to begin generating cleaning tasks.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      )}
      <ScheduleForm open={editorOpen} onClose={() => setEditorOpen(false)} schedule={editing} resources={resources} contractors={contractors} onSaved={refresh} />
    </div>
  )
}
