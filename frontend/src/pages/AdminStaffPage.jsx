import { useEffect, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Edit3,
  HardHat,
  Search,
  ShieldCheck,
  UserRound,
  Users,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import Modal from '../components/ui/Modal.jsx'
import SelectField from '../components/ui/SelectField.jsx'
import TextField from '../components/ui/TextField.jsx'
import StaffImportPanel from '../components/admin/StaffImportPanel.jsx'
import { api, getApiError } from '../lib/api.js'

const staffRoles = [['worker', 'Worker'], ['contractor', 'Contractor'], ['supervisor', 'Supervisor']]

function StatusBadge({ status }) {
  const tone = status === 'active' ? 'success' : status === 'pending' ? 'warning' : 'neutral'
  return <Badge tone={tone} dot>{status}</Badge>
}

function StaffForm({ open, onClose, staff, areas, contractors, onSaved }) {
  const [form, setForm] = useState(emptyStaffForm())
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const role = staff?.role || form.role

  useEffect(() => {
    setError('')
    setForm(staff ? {
      fullName: staff.fullName,
      email: staff.email,
      role: staff.role,
      phone: staff.phone || '',
      employeeId: staff.employeeId || '',
      contractorId: staff.contractor?.id || '',
      assignedAreas: staff.assignedAreas.map((area) => area.id),
      password: '',
    } : emptyStaffForm())
  }, [staff, open])

  function updateField(event) {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
  }

  function toggleArea(areaId) {
    setForm((current) => ({
      ...current,
      assignedAreas: current.assignedAreas.includes(areaId)
        ? current.assignedAreas.filter((id) => id !== areaId)
        : [...current.assignedAreas, areaId],
    }))
  }

  async function submit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    const payload = {
      fullName: form.fullName,
      email: form.email,
      phone: form.phone,
      employeeId: form.employeeId,
      ...(role === 'worker' ? { contractorId: form.contractorId } : {}),
      ...(['contractor', 'supervisor'].includes(role) ? { assignedAreas: form.assignedAreas } : {}),
      ...(!staff ? { role, password: form.password } : {}),
    }
    try {
      if (staff) await api.patch(`/admin/staff/${staff.id}`, payload)
      else await api.post('/admin/staff', payload)
      toast.success(staff ? 'Staff details updated.' : 'Staff account created.')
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

  return (
    <Modal open={open} onClose={onClose} title={staff ? 'Edit staff details' : 'Add staff account'} className="admin-modal">
      <form className="admin-modal-form" onSubmit={submit}>
        {!staff && <SelectField label="Staff role" name="role" value={form.role} onChange={updateField} required>
          {staffRoles.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
        </SelectField>}
        <div className="admin-form-row">
          <TextField label="Full name" name="fullName" value={form.fullName} onChange={updateField} autoComplete="name" minLength={2} maxLength={100} required />
          <TextField label="Employee ID" name="employeeId" value={form.employeeId} onChange={updateField} placeholder="Optional" maxLength={32} />
        </div>
        <TextField label="Email address" name="email" type="email" value={form.email} onChange={updateField} autoComplete="email" maxLength={254} required />
        <TextField label="Phone number" name="phone" type="tel" value={form.phone} onChange={updateField} autoComplete="tel" placeholder="Optional" maxLength={24} />
        {!staff && <TextField label="Initial password" name="password" type="password" value={form.password} onChange={updateField} autoComplete="new-password" minLength={10} maxLength={72} hint="At least 10 characters; share this securely with the new staff member." required />}
        {role === 'worker' && <SelectField label="Assigned contractor" name="contractorId" value={form.contractorId} onChange={updateField}>
          <option value="">No contractor assigned</option>
          {contractors.map((contractor) => <option value={contractor.id} key={contractor.id}>{contractor.fullName} · {contractor.email}</option>)}
        </SelectField>}
        {['contractor', 'supervisor'].includes(role) && (
          <fieldset className="area-assignment-fieldset">
            <legend>{role === 'supervisor' ? 'Supervised campus areas' : 'Assigned campus areas'}</legend>
            <p>Buildings cannot be assigned directly. Select the areas this {role} can access.</p>
            <div className="area-assignment-list">
              {areas.map((area) => <label key={area._id}><input type="checkbox" checked={form.assignedAreas.includes(area._id)} onChange={() => toggleArea(area._id)} /><span><b>{area.name}</b><small>{area.resourceId} · {area.type}</small></span></label>)}
              {!areas.length && <span className="area-empty">Add campus resources before assigning contractor areas.</span>}
            </div>
          </fieldset>
        )}
        {error && <div className="auth-error" role="alert">{error}</div>}
        <div className="modal-actions"><Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button><Button type="submit" disabled={saving}>{saving ? 'Saving…' : staff ? 'Save changes' : 'Create staff account'}</Button></div>
      </form>
    </Modal>
  )
}

function emptyStaffForm() {
  return { fullName: '', email: '', role: 'worker', phone: '', employeeId: '', contractorId: '', assignedAreas: [], password: '' }
}

function PerformanceDialog({ open, onClose, staff }) {
  const [performance, setPerformance] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open || !staff) return undefined
    let active = true
    setLoading(true)
    setPerformance(null)
    setError('')
    api.get(`/admin/staff/${staff.id}/performance`)
      .then(({ data }) => { if (active) setPerformance(data.performance) })
      .catch((requestError) => { if (active) setError(getApiError(requestError)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [open, staff])

  return (
    <Modal open={open} onClose={onClose} title="Individual performance" className="admin-modal">
      {loading && <div className="table-state" role="status">Loading performance…</div>}
      {error && <div className="auth-error" role="alert">{error}</div>}
      {performance && <>
        <div className="performance-staff-head"><span className="staff-avatar"><HardHat size={17} /></span><div><h3>{performance.staff.fullName}</h3><span>{performance.staff.employeeId || 'No employee ID'} · {performance.staff.role}</span></div></div>
        <div className="performance-stat-grid"><div><small>Completed tasks</small><b>{performance.completedTasks}</b></div><div><small>Recorded cleanings</small><b>{performance.recordedCleanings}</b></div><div><small>Avg. hygiene score</small><b>{performance.averageHygieneScore == null ? '—' : `${performance.averageHygieneScore}%`}</b></div></div>
        <div className="history-heading"><span className="panel-eyebrow">RECENT CLEANING CHECKS</span></div>
        {performance.recentCleaning.length ? <div className="resource-history-list">{performance.recentCleaning.map((record) => <article className="history-row" key={record._id}><span className="history-check"><ShieldCheck size={14} /></span><div><b>{record.resource?.name || 'Campus resource'}</b><small>{new Date(record.completedAt).toLocaleString()}</small></div><Badge tone={record.hygieneScore >= 80 ? 'success' : 'warning'}>{record.hygieneScore == null ? 'No score' : `${record.hygieneScore}%`}</Badge></article>)}</div> : <p className="history-empty">No cleaning records are linked to this staff account yet.</p>}
      </>}
      <div className="modal-actions"><Button variant="outline" onClick={onClose}>Close</Button></div>
    </Modal>
  )
}

export default function AdminStaffPage() {
  const [staffMembers, setStaffMembers] = useState([])
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 })
  const [areas, setAreas] = useState([])
  const [contractors, setContractors] = useState([])
  const [staffCounts, setStaffCounts] = useState({ worker: 0, contractor: 0, supervisor: 0 })
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [refreshKey, setRefreshKey] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editorOpen, setEditorOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [performanceStaff, setPerformanceStaff] = useState(null)
  const [performanceOpen, setPerformanceOpen] = useState(false)
  const [busyId, setBusyId] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    const params = { page, limit: 10 }
    if (search.trim()) params.search = search.trim()
    if (roleFilter !== 'all') params.role = roleFilter
    if (statusFilter !== 'all') params.status = statusFilter
    api.get('/admin/staff', { params })
      .then(({ data }) => {
        if (!active) return
        setStaffMembers(data.staff)
        setPagination(data.pagination)
      })
      .catch((requestError) => { if (active) setError(getApiError(requestError)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [page, search, roleFilter, statusFilter, refreshKey])

  useEffect(() => {
    let active = true
    Promise.all([
      api.get('/admin/resources/tree'),
      api.get('/admin/staff', { params: { role: 'contractor', status: 'active', limit: 100 } }),
      ...staffRoles.map(([role]) => api.get('/admin/staff', { params: { role, limit: 1 } })),
    ])
      .then(([resourceResponse, staffResponse, ...countResponses]) => {
        if (!active) return
        setAreas(resourceResponse.data.resources.filter((resource) => resource.type !== 'building'))
        setContractors(staffResponse.data.staff)
        setStaffCounts(Object.fromEntries(staffRoles.map(([role], index) => [role, countResponses[index].data.pagination.total])))
      })
      .catch((requestError) => {
        if (active) toast.error(`Could not load assignment options: ${getApiError(requestError)}`)
      })
    return () => { active = false }
  }, [refreshKey])

  function refresh() {
    setRefreshKey((key) => key + 1)
  }

  function openEditor(member = null) {
    setEditing(member)
    setEditorOpen(true)
  }

  async function toggleStatus(member) {
    const nextStatus = member.status === 'active' ? 'suspended' : 'active'
    setBusyId(member.id)
    try {
      await api.patch(`/admin/users/${member.id}/status`, { status: nextStatus })
      toast.success(`${member.fullName} ${nextStatus === 'active' ? 'activated' : 'deactivated'}.`)
      refresh()
    } catch (requestError) {
      toast.error(getApiError(requestError))
    } finally {
      setBusyId('')
    }
  }

  return (
    <div className="admin-management-page">
      <div className="dashboard-welcome">
        <div><h1>Staff management</h1></div>
        <Button onClick={() => openEditor()}><Users size={16} /> Add staff</Button>
      </div>
      <div className="staff-summary-row">
        <Card className="kpi-card">
          <div className="kpi-card-head">
            <span className="kpi-card-label">Total workers</span>
            <span className="kpi-card-icon kpi-icon-green"><HardHat size={17} strokeWidth={2.1} /></span>
          </div>
          <div className="kpi-card-body"><strong className="kpi-card-value">{staffCounts.worker}</strong></div>
        </Card>
        <Card className="kpi-card">
          <div className="kpi-card-head">
            <span className="kpi-card-label">Total contractors</span>
            <span className="kpi-card-icon kpi-icon-teal"><Users size={17} strokeWidth={2.1} /></span>
          </div>
          <div className="kpi-card-body"><strong className="kpi-card-value">{staffCounts.contractor}</strong></div>
        </Card>
        <Card className="kpi-card">
          <div className="kpi-card-head">
            <span className="kpi-card-label">Total supervisors</span>
            <span className="kpi-card-icon kpi-icon-blue"><ShieldCheck size={17} strokeWidth={2.1} /></span>
          </div>
          <div className="kpi-card-body"><strong className="kpi-card-value">{staffCounts.supervisor}</strong></div>
        </Card>
      </div>
      <StaffImportPanel onImported={refresh} />
      <Card className="admin-list-card">
        <div className="account-list-heading"><div><h2>Campus staff</h2><p>{pagination.total} staff accounts</p></div><Button variant="outline" size="sm" onClick={refresh} disabled={loading}>Refresh</Button></div>
        <div className="admin-filters">
          <label className="account-search"><Search size={16} /><input aria-label="Search staff" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} placeholder="Search name, email or employee ID" />{search && <button type="button" aria-label="Clear search" onClick={() => { setSearch(''); setPage(1) }}><X size={14} /></button>}</label>
          <SelectField label="Filter by role" aria-label="Filter by role" value={roleFilter} onChange={(event) => { setRoleFilter(event.target.value); setPage(1) }}><option value="all">All roles</option>{staffRoles.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</SelectField>
          <SelectField label="Filter by status" aria-label="Filter by status" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1) }}><option value="all">All statuses</option><option value="active">Active</option><option value="pending">Pending</option><option value="suspended">Deactivated</option><option value="rejected">Rejected</option></SelectField>
        </div>
        {error && <div className="auth-error admin-inline-error" role="alert">{error}<button type="button" onClick={refresh}>Retry</button></div>}
        {loading ? <div className="table-state" role="status">Loading campus staff…</div> : (
          <div className="account-table-wrap admin-table-wrap">
            <table className="account-table admin-data-table">
              <thead><tr><th scope="col">Staff member</th><th scope="col">Role</th><th scope="col">Assignments</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead>
              <tbody>
                {staffMembers.map((member) => (
                  <tr key={member.id}>
                    <td><div className="account-identity"><span className="staff-avatar">{member.role === 'supervisor' ? <ShieldCheck size={15} /> : member.role === 'contractor' ? <Users size={15} /> : <HardHat size={15} />}</span><span><b>{member.fullName}</b><small>{member.email}{member.employeeId ? ` · ${member.employeeId}` : ''}{member.phone ? ` · ${member.phone}` : ''}</small></span></div></td>
                    <td><span className="resource-type-pill">{member.role}</span></td>
                    <td>{member.role === 'worker' ? member.contractor?.fullName || 'No contractor' : member.assignedAreas.length ? member.assignedAreas.map((area) => area.name).join(', ') : member.role === 'supervisor' ? 'Campus-wide' : 'No campus areas'}</td>
                    <td><StatusBadge status={member.status} /></td>
                    <td><div className="resource-actions">
                      <button type="button" className="icon-button" aria-label={`View ${member.fullName} performance`} title="View performance" onClick={() => { setPerformanceStaff(member); setPerformanceOpen(true) }}><UserRound size={15} /></button>
                      <button type="button" className="icon-button" aria-label={`Edit ${member.fullName}`} title="Edit staff details and assignments" onClick={() => openEditor(member)}><Edit3 size={15} /></button>
                      {member.status === 'active' || member.status === 'suspended' ? <Button size="sm" variant={member.status === 'active' ? 'outline' : 'primary'} onClick={() => toggleStatus(member)} disabled={busyId === member.id}>{busyId === member.id ? 'Saving…' : member.status === 'active' ? 'Deactivate' : 'Activate'}</Button> : <span className="self-account-note">Use account management</span>}
                    </div></td>
                  </tr>
                ))}
                {!staffMembers.length && <tr><td className="account-empty" colSpan="5">No staff members match these filters. Add a worker, contractor or supervisor to begin.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
        <div className="admin-pagination"><span>Showing {pagination.total ? (page - 1) * 10 + 1 : 0}–{Math.min(page * 10, pagination.total)} of {pagination.total}</span><div><Button variant="outline" size="sm" aria-label="Previous page" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={page <= 1 || loading}><ChevronLeft size={15} /> Previous</Button><span>Page {page} of {Math.max(pagination.pages, 1)}</span><Button variant="outline" size="sm" aria-label="Next page" onClick={() => setPage((value) => Math.min(pagination.pages, value + 1))} disabled={page >= pagination.pages || loading}>Next <ChevronRight size={15} /></Button></div></div>
      </Card>
      <StaffForm open={editorOpen} onClose={() => setEditorOpen(false)} staff={editing} areas={areas} contractors={contractors} onSaved={refresh} />
      <PerformanceDialog open={performanceOpen} onClose={() => setPerformanceOpen(false)} staff={performanceStaff} />
    </div>
  )
}
