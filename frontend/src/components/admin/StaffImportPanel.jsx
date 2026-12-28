import { useEffect, useRef, useState } from 'react'
import { AlertCircle, CheckCircle2, FileJson2, History, Upload } from 'lucide-react'
import { toast } from 'sonner'
import Badge from '../ui/Badge.jsx'
import Button from '../ui/Button.jsx'
import Card from '../ui/Card.jsx'
import TextField from '../ui/TextField.jsx'
import { api, getApiError } from '../../lib/api.js'

const FILE_LIMIT_BYTES = 1024 * 1024

export default function StaffImportPanel({ onImported }) {
  const fileRef = useRef(null)
  const [fileName, setFileName] = useState('')
  const [records, setRecords] = useState(null)
  const [preview, setPreview] = useState(null)
  const [initialPassword, setInitialPassword] = useState('')
  const [result, setResult] = useState(null)
  const [history, setHistory] = useState([])
  const [historyError, setHistoryError] = useState('')
  const [expandedImportId, setExpandedImportId] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    setHistoryError('')
    api.get('/admin/staff/imports', { params: { limit: 5 } })
      .then(({ data }) => { if (active) setHistory(data.imports) })
      .catch((error) => { if (active) setHistoryError(getApiError(error)) })
    return () => { active = false }
  }, [result])

  async function chooseFile(event) {
    const file = event.target.files?.[0]
    if (!file) return
    setBusy(true)
    setResult(null)
    setPreview(null)
    setRecords(null)
    setInitialPassword('')
    setFileName(file.name)
    try {
      if (file.size > FILE_LIMIT_BYTES) throw new Error('Choose a JSON file smaller than 1 MB.')
      const parsed = JSON.parse(await file.text())
      setRecords(parsed)
      const { data } = await api.post('/admin/staff/import/preview', { records: parsed, fileName: file.name })
      setPreview(data.preview)
    } catch (error) {
      const message = error.response ? getApiError(error) : error.message || 'Could not read this JSON file.'
      setResult({ message, rowErrors: [] })
      toast.error(message)
    } finally {
      setBusy(false)
    }
  }

  async function importRecords() {
    setBusy(true)
    setResult(null)
    try {
      const { data } = await api.post('/admin/staff/import', { records, fileName, initialPassword })
      setResult(data)
      setInitialPassword('')
      onImported()
      if (data.summary.failedRows) {
        toast.warning(`${data.summary.importedRows} imported; ${data.summary.failedRows} row${data.summary.failedRows === 1 ? '' : 's'} need attention.`)
      } else {
        toast.success(`${data.summary.importedRows} staff account${data.summary.importedRows === 1 ? '' : 's'} imported.`)
      }
    } catch (error) {
      const response = error.response?.data
      if (response?.rowErrors) setResult(response)
      toast.error(getApiError(error))
    } finally {
      setBusy(false)
    }
  }

  const previewReady = preview?.validCount > 0

  return (
    <Card className="staff-import-panel">
      <div className="staff-import-heading">
        <span className="staff-import-icon"><FileJson2 size={18} /></span>
        <div><h2>Import staff from JSON</h2><p>Preview and validate up to 50 workers, contractors or supervisors before creating accounts.</p></div>
        <a className="staff-sample-link" href="/sample-staff-50.json" download>Download 50-record sample</a>
      </div>

      <div className="staff-import-security-note">
        <AlertCircle size={16} />
        <p>JSON must include fullName, email, role and employeeId. Passwords are never accepted in the file or import history. You will set one initial password for this batch.</p>
      </div>

      <div className="staff-import-controls">
        <input ref={fileRef} type="file" accept=".json,application/json" onChange={chooseFile} aria-label="Choose a staff JSON file" />
        <Button type="button" variant="outline" onClick={() => fileRef.current?.click()} disabled={busy}><Upload size={15} />{busy ? 'Validating…' : 'Choose JSON file'}</Button>
        {fileName && <span className="staff-import-filename">{fileName}</span>}
      </div>

      {preview && (
        <section className="staff-import-preview" aria-live="polite">
          <div className="staff-import-result-heading">
            <div><b>Import preview</b><span>{preview.totalRows} rows in {fileName}</span></div>
            <div className="staff-import-counts"><Badge tone="success">{preview.validCount} ready</Badge><Badge tone={preview.failedCount ? 'warning' : 'neutral'}>{preview.failedCount} need attention</Badge></div>
          </div>
          {preview.validRecords.length > 0 && (
            <div className="staff-import-table-wrap">
              <table className="staff-import-table">
                <thead><tr><th>Row</th><th>Name</th><th>Email</th><th>Employee ID</th><th>Role</th></tr></thead>
                <tbody>{preview.validRecords.map((record) => <tr key={record.row}><td>{record.row}</td><td>{record.fullName}</td><td>{record.email}</td><td>{record.employeeId}</td><td>{record.role}</td></tr>)}</tbody>
              </table>
            </div>
          )}
          {preview.rowErrors.length > 0 && (
            <div className="staff-import-errors"><b>Rows needing attention</b>{preview.rowErrors.map((row) => <p key={row.row}><strong>Row {row.row}:</strong> {row.messages.join(' ')}</p>)}</div>
          )}
          {previewReady && (
            <div className="staff-import-submit">
              <TextField label="Shared initial password" type="password" autoComplete="new-password" minLength={10} maxLength={72} value={initialPassword} onChange={(event) => setInitialPassword(event.target.value)} hint="At least 10 characters; deliver it to staff securely outside this app." />
              <Button type="button" onClick={importRecords} disabled={busy || initialPassword.length < 10}>{busy ? 'Importing…' : `Import ${preview.validCount} valid accounts`}</Button>
            </div>
          )}
        </section>
      )}

      {result && (
        <section className="staff-import-final-result" role="status" aria-live="polite">
          {result.summary ? <>
            {result.summary.importedRows ? <CheckCircle2 size={17} /> : <AlertCircle size={17} />}
            <div><b>{result.message}</b><span>{result.summary.importedRows} imported · {result.summary.failedRows} failed · {result.summary.roleCounts.worker} workers · {result.summary.roleCounts.contractor} contractors · {result.summary.roleCounts.supervisor} supervisors</span></div>
            {result.rowErrors?.length > 0 && <div className="staff-import-errors">{result.rowErrors.map((row) => <p key={row.row}><strong>Row {row.row}:</strong> {row.messages.join(' ')}</p>)}</div>}
          </> : <><AlertCircle size={17} /><div><b>Could not prepare this file</b><span>{result.message}</span></div></>}
        </section>
      )}

      <div className="staff-import-history">
        <div className="staff-import-history-title"><History size={15} /><b>Recent import history</b></div>
        {historyError ? <p className="staff-import-history-error">{historyError}</p> : history.length ? history.map((entry) => (
          <div className="staff-import-history-row" key={entry._id}>
            <span><b>{entry.fileName}</b><small>{new Date(entry.createdAt).toLocaleString()} · {entry.importedBy?.fullName || 'Admin'}</small></span>
            <span>{entry.importedRows}/{entry.totalRows} imported</span>
            <Badge tone={entry.status === 'completed' ? 'success' : entry.status === 'partial' ? 'warning' : 'neutral'}>{entry.status}</Badge>
            <button type="button" className="staff-import-history-toggle" aria-expanded={expandedImportId === entry._id} onClick={() => setExpandedImportId((current) => current === entry._id ? '' : entry._id)}>{expandedImportId === entry._id ? 'Hide details' : 'Details'}</button>
            {expandedImportId === entry._id && (
              <div className="staff-import-history-errors">
                {entry.rowErrors?.length
                  ? entry.rowErrors.map((row) => <p key={row.row}><strong>Row {row.row}:</strong> {row.messages.join(' ')}</p>)
                  : <p>No failed rows were recorded for this import.</p>}
              </div>
            )}
          </div>
        )) : <p className="staff-import-history-empty">No staff imports have been recorded.</p>}
      </div>
    </Card>
  )
}
