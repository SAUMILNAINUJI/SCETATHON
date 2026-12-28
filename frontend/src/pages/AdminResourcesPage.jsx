import { useEffect, useMemo, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  Edit3,
  Eye,
  Plus,
  Printer,
  QrCode,
  Search,
  Trash2,
  Trees,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import Modal from '../components/ui/Modal.jsx'
import SelectField from '../components/ui/SelectField.jsx'
import TextField from '../components/ui/TextField.jsx'
import { api, getApiError } from '../lib/api.js'

const resourceTypes = [
  ['building', 'Building'],
  ['block', 'Block'],
  ['floor', 'Floor'],
  ['classroom', 'Classroom'],
  ['washroom', 'Washroom / toilet block'],
  ['laboratory', 'Laboratory'],
  ['facility', 'Other facility'],
]

const frequencyOptions = [
  ['multiple-daily', 'Multiple times daily'],
  ['daily', 'Daily'],
  ['twice-weekly', 'Twice weekly'],
  ['weekly', 'Weekly'],
  ['fortnightly', 'Fortnightly'],
  ['monthly', 'Monthly'],
  ['custom', 'Custom interval'],
]

const parentType = { block: 'building', floor: 'block', classroom: 'floor', washroom: 'floor', laboratory: 'floor', facility: 'floor' }
const typeLabels = Object.fromEntries(resourceTypes)

function ResourceForm({ open, onClose, resource, resources, onSaved }) {
  const [form, setForm] = useState(emptyResourceForm())
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const type = resource?.type || form.type
  const options = useMemo(() => resources.filter((item) => item.type === parentType[type] && item._id !== resource?._id), [resources, resource, type])

  useEffect(() => {
    setError('')
    setForm(resource ? {
      name: resource.name,
      type: resource.type,
      parentId: resource.parent?._id || resource.parent || '',
      cleaningFrequency: resource.cleaningFrequency || 'daily',
      customFrequencyDays: resource.customFrequencyDays || '',
      usageScore: resource.usageScore ?? 50,
      notes: resource.notes || '',
    } : emptyResourceForm())
  }, [resource, open])

  function updateField(event) {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value, ...(name === 'type' ? { parentId: '' } : {}) }))
  }

  async function submit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    const payload = {
      ...form,
      type,
      parentId: parentType[type] ? form.parentId : null,
      customFrequencyDays: form.cleaningFrequency === 'custom' ? Number(form.customFrequencyDays) : undefined,
      usageScore: Number(form.usageScore),
    }
    try {
      if (resource) await api.patch(`/admin/resources/${resource._id}`, payload)
      else await api.post('/admin/resources', payload)
      toast.success(resource ? 'Campus resource updated.' : 'Campus resource created.')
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
    <Modal open={open} onClose={onClose} title={resource ? 'Edit campus resource' : 'Add campus resource'} className="admin-modal">
      <form className="admin-modal-form" onSubmit={submit}>
        {!resource && <SelectField label="Resource type" name="type" value={form.type} onChange={updateField} required>
          {resourceTypes.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
        </SelectField>}
        <TextField label="Resource name" name="name" value={form.name} onChange={updateField} placeholder="e.g. North academic block" minLength={2} maxLength={120} required />
        {parentType[type] && (
          <SelectField label={`Parent ${parentType[type]}`} name="parentId" value={form.parentId} onChange={updateField} required>
            <option value="">Select a {parentType[type]}</option>
            {options.map((option) => <option value={option._id} key={option._id}>{option.name} · {option.resourceId}</option>)}
          </SelectField>
        )}
        <SelectField label="Cleaning frequency" name="cleaningFrequency" value={form.cleaningFrequency} onChange={updateField} required>
          {frequencyOptions.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
        </SelectField>
        {form.cleaningFrequency === 'custom' && <TextField label="Clean every (days)" name="customFrequencyDays" type="number" min="1" max="365" value={form.customFrequencyDays} onChange={updateField} required />}
        <TextField label="Resource usage score (0–100)" name="usageScore" type="number" min="0" max="100" step="1" value={form.usageScore} onChange={updateField} hint="Higher usage adds weight to this resource’s cleaning priority." required />
        <label className="field">
          <span className="field-label">Notes <span className="field-optional">Optional</span></span>
          <textarea className="input resource-notes-input" name="notes" value={form.notes} onChange={updateField} maxLength={500} placeholder="Helpful location or maintenance details" />
        </label>
        {resource && <p className="resource-id-readonly">Resource ID <b>{resource.resourceId}</b> <span>Generated IDs cannot be changed.</span></p>}
        {error && <div className="auth-error" role="alert">{error}</div>}
        <div className="modal-actions"><Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button><Button type="submit" disabled={saving}>{saving ? 'Saving…' : resource ? 'Save changes' : 'Create resource'}</Button></div>
      </form>
    </Modal>
  )
}

function emptyResourceForm() {
  return { name: '', type: 'building', parentId: '', cleaningFrequency: 'daily', customFrequencyDays: '', usageScore: 50, notes: '' }
}

function ResourceDetails({ open, onClose, resource }) {
  const [details, setDetails] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open || !resource) return undefined
    let active = true
    setLoading(true)
    setDetails(null)
    setError('')
    api.get(`/admin/resources/${resource._id}`)
      .then(({ data }) => { if (active) setDetails(data) })
      .catch((requestError) => { if (active) setError(getApiError(requestError)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [open, resource])

  return (
    <Modal open={open} onClose={onClose} title="Resource details & cleaning history" className="admin-modal">
      {loading && <div className="table-state" role="status">Loading resource details…</div>}
      {error && <div className="auth-error" role="alert">{error}</div>}
      {details && (
        <div className="resource-details">
          <div className="resource-detail-head"><span className="resource-detail-icon"><Trees size={20} /></span><div><h3>{details.resource.name}</h3><span>{typeLabels[details.resource.type]} · {details.resource.resourceId}</span></div></div>
          <div className="resource-detail-grid">
            <div><small>Parent location</small><b>{details.resource.parent?.name || 'Campus root'}</b></div>
            <div><small>Cleaning frequency</small><b>{frequencyOptions.find(([value]) => value === details.resource.cleaningFrequency)?.[1] || details.resource.cleaningFrequency}{details.resource.customFrequencyDays ? ` · every ${details.resource.customFrequencyDays} days` : ''}</b></div>
            <div><small>Usage score</small><b>{details.resource.usageScore ?? 50} / 100</b></div>
          </div>
          {details.resource.notes && <p className="resource-detail-notes">{details.resource.notes}</p>}
          <div className="history-heading"><span className="panel-eyebrow">CLEANING HISTORY</span><Badge tone="neutral">{details.cleaningHistory.length} records</Badge></div>
          {details.cleaningHistory.length ? (
            <div className="resource-history-list">{details.cleaningHistory.map((record) => (
              <article className="history-row" key={record._id}>
                <span className="history-check"><Clock3 size={14} /></span>
                <div><b>{record.performedBy?.fullName || 'Campus team'}</b><small>{new Date(record.completedAt).toLocaleString()} {record.notes ? `· ${record.notes}` : ''}</small></div>
                <Badge tone={record.hygieneScore >= 80 ? 'success' : 'warning'}>{record.hygieneScore == null ? 'No score' : `${record.hygieneScore}%`}</Badge>
              </article>
            ))}</div>
          ) : <p className="history-empty">No cleaning checks have been recorded for this resource yet.</p>}
        </div>
      )}
      <div className="modal-actions"><Button variant="outline" onClick={onClose}>Close</Button></div>
    </Modal>
  )
}

function QrDialog({ open, onClose, resource }) {
  const [qr, setQr] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open || !resource) return undefined
    let active = true
    setLoading(true)
    setError('')
    setQr(null)
    api.get(`/admin/resources/${resource._id}/qr`)
      .then(({ data }) => { if (active) setQr(data) })
      .catch((requestError) => { if (active) setError(getApiError(requestError)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [open, resource])

  return (
    <Modal open={open} onClose={onClose} title="Resource QR code" className="admin-modal">
      <div className="qr-dialog">
        <p>Scan this code to identify <b>{resource?.name}</b> on campus.</p>
        {loading && <div className="table-state" role="status">Generating secure resource code…</div>}
        {error && <div className="auth-error" role="alert">{error}</div>}
        {qr && <><img src={qr.qrDataUrl} alt={`QR code for ${resource.name}`} /><code>{qr.qrValue}</code><a className="button button-outline button-sm qr-download" href={qr.qrDataUrl} download={`${resource.resourceId}-qr.png`}><Download size={14} /> Download PNG</a></>}
      </div>
      <div className="modal-actions"><Button variant="outline" onClick={onClose}>Close</Button></div>
    </Modal>
  )
}

export default function AdminResourcesPage() {
  const [resources, setResources] = useState([])
  const [treeResources, setTreeResources] = useState([])
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 })
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [refreshKey, setRefreshKey] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editorOpen, setEditorOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [selected, setSelected] = useState(null)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [qrOpen, setQrOpen] = useState(false)
  const [printSheetOpen, setPrintSheetOpen] = useState(false)
  const [printItems, setPrintItems] = useState([])
  const [printLoading, setPrintLoading] = useState(false)
  const [deletingId, setDeletingId] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    const params = { page, limit: 10 }
    if (search.trim()) params.search = search.trim()
    if (typeFilter !== 'all') params.type = typeFilter
    api.get('/admin/resources', { params })
      .then(({ data }) => {
        if (!active) return
        setResources(data.resources)
        setPagination(data.pagination)
      })
      .catch((requestError) => { if (active) setError(getApiError(requestError)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [page, search, typeFilter, refreshKey])

  useEffect(() => {
    let active = true
    api.get('/admin/resources/tree')
      .then(({ data }) => { if (active) setTreeResources(data.resources) })
      .catch((requestError) => { if (active) toast.error(getApiError(requestError)) })
    return () => { active = false }
  }, [refreshKey])

  function refresh() {
    setRefreshKey((key) => key + 1)
  }

  function openEditor(resource = null) {
    setEditing(resource)
    setEditorOpen(true)
  }

  function showDetails(resource) {
    setSelected(resource)
    setDetailsOpen(true)
  }

  function showQr(resource) {
    setSelected(resource)
    setQrOpen(true)
  }

  async function openPrintSheet() {
    setPrintSheetOpen(true)
    setPrintLoading(true)
    try {
      const leafResources = treeResources.filter((item) => !['building', 'block', 'floor'].includes(item.type))
      const results = await Promise.all(
        leafResources.map(async (item) => {
          const { data } = await api.get(`/admin/resources/${item._id}/qr`)
          return { ...item, qrDataUrl: data.qrDataUrl, qrValue: data.qrValue }
        }),
      )
      setPrintItems(results)
    } catch (requestError) {
      toast.error(getApiError(requestError))
    } finally {
      setPrintLoading(false)
    }
  }

  async function deleteResource(resource) {
    if (!window.confirm(`Delete “${resource.name}”? This cannot be undone.`)) return
    setDeletingId(resource._id)
    try {
      await api.delete(`/admin/resources/${resource._id}`)
      toast.success('Campus resource deleted.')
      if (page > 1 && resources.length === 1) setPage((current) => Math.max(1, current - 1))
      refresh()
    } catch (requestError) {
      toast.error(getApiError(requestError))
    } finally {
      setDeletingId('')
    }
  }

  return (
    <div className="admin-management-page">
      <div className="dashboard-welcome">
        <div><span className="section-kicker">CAMPUS OPERATIONS</span><h1>Campus resources</h1><p>Organize campus locations, cleaning frequencies and resource QR codes.</p></div>
        <div className="resource-header-actions">
          <Button variant="outline" onClick={openPrintSheet}><Printer size={16} /> Print all QRs</Button>
          <Button onClick={() => openEditor()}><Plus size={16} /> Add resource</Button>
        </div>
      </div>
      <Card className="admin-list-card">
        <div className="account-list-heading"><div><h2>Resource directory</h2><p>{pagination.total} resources · Hierarchical campus locations</p></div><Button variant="outline" size="sm" onClick={refresh} disabled={loading}>Refresh list</Button></div>
        <div className="admin-filters">
          <label className="account-search"><Search size={16} /><input aria-label="Search resources" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} placeholder="Search name or resource ID" />{search && <button type="button" aria-label="Clear search" onClick={() => { setSearch(''); setPage(1) }}><X size={14} /></button>}</label>
          <SelectField label="Filter by resource type" aria-label="Filter by resource type" value={typeFilter} onChange={(event) => { setTypeFilter(event.target.value); setPage(1) }}>
            <option value="all">All resource types</option>
            {resourceTypes.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
          </SelectField>
        </div>
        {error && <div className="auth-error admin-inline-error" role="alert">{error}<button type="button" onClick={refresh}>Retry</button></div>}
        {loading ? <div className="table-state" role="status">Loading campus resources…</div> : (
          <div className="account-table-wrap admin-table-wrap">
            <table className="account-table admin-data-table">
              <thead><tr><th scope="col">Resource</th><th scope="col">Type</th><th scope="col">Parent location</th><th scope="col">Cleaning frequency</th><th scope="col">Actions</th></tr></thead>
              <tbody>
                {resources.map((resource) => (
                  <tr key={resource._id}>
                    <td><div className="account-identity"><span className="resource-avatar"><Trees size={15} /></span><span><b>{resource.name}</b><small>{resource.resourceId}</small></span></div></td>
                    <td><span className="resource-type-pill">{typeLabels[resource.type] || resource.type}</span></td>
                    <td>{resource.parent?.name || 'Campus root'}</td>
                    <td>{frequencyOptions.find(([value]) => value === resource.cleaningFrequency)?.[1] || resource.cleaningFrequency}{resource.customFrequencyDays ? <small className="frequency-custom">Every {resource.customFrequencyDays} days</small> : null}</td>
                    <td><div className="resource-actions">
                      <button type="button" className="icon-button" aria-label={`View ${resource.name} details`} title="View details and cleaning history" onClick={() => showDetails(resource)}><Eye size={15} /></button>
                      <button type="button" className="icon-button" aria-label={`Show QR code for ${resource.name}`} title="Show QR code" onClick={() => showQr(resource)}><QrCode size={15} /></button>
                      <button type="button" className="icon-button" aria-label={`Edit ${resource.name}`} title="Edit resource" onClick={() => openEditor(resource)}><Edit3 size={15} /></button>
                      <button type="button" className="icon-button resource-delete" aria-label={`Delete ${resource.name}`} title="Delete resource" onClick={() => deleteResource(resource)} disabled={deletingId === resource._id}><Trash2 size={15} /></button>
                    </div></td>
                  </tr>
                ))}
                {!resources.length && <tr><td className="account-empty" colSpan="5">No campus resources match these filters. Add a resource to begin building the campus hierarchy.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
        <div className="admin-pagination"><span>Showing {pagination.total ? (page - 1) * 10 + 1 : 0}–{Math.min(page * 10, pagination.total)} of {pagination.total}</span><div><Button variant="outline" size="sm" aria-label="Previous page" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={page <= 1 || loading}><ChevronLeft size={15} /> Previous</Button><span>Page {page} of {Math.max(pagination.pages, 1)}</span><Button variant="outline" size="sm" aria-label="Next page" onClick={() => setPage((value) => Math.min(pagination.pages, value + 1))} disabled={page >= pagination.pages || loading}>Next <ChevronRight size={15} /></Button></div></div>
        <div className="account-list-foot"><Trees size={14} /> Resources with children, cleaning history, scheduled tasks or contractor assignments are protected from deletion.</div>
      </Card>
      <ResourceForm open={editorOpen} onClose={() => setEditorOpen(false)} resource={editing} resources={treeResources} onSaved={refresh} />
      <ResourceDetails open={detailsOpen} onClose={() => setDetailsOpen(false)} resource={selected} />
      <QrDialog open={qrOpen} onClose={() => setQrOpen(false)} resource={selected} />
      <Modal open={printSheetOpen} onClose={() => setPrintSheetOpen(false)} title="Printable QR sheet" className="admin-modal qr-print-modal">
        {printLoading ? (
          <div className="table-state" role="status">Preparing QR codes…</div>
        ) : printItems.length === 0 ? (
          <div className="table-state">No rooms or washrooms found yet.</div>
        ) : (
          <>
            <div className="qr-print-actions">
              <Button onClick={() => window.print()}><Printer size={15} /> Print sheet</Button>
            </div>
            <div className="qr-print-grid">
              {printItems.map((item) => (
                <div key={item._id} className="qr-print-card">
                  <img src={item.qrDataUrl} alt={`QR code for ${item.name}`} />
                  <b>{item.name}</b>
                  <small>{item.resourceId}</small>
                </div>
              ))}
            </div>
          </>
        )}
      </Modal>
    </div>
  )
}
