import { AlertTriangle } from 'lucide-react'
import Button from './Button.jsx'
import Modal from './Modal.jsx'

export default function ConfirmDialog({
  open,
  title = 'Confirm action',
  description = 'Are you sure you want to continue?',
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  busy = false,
  onConfirm,
  onCancel,
}) {
  return (
    <Modal open={open} onClose={onCancel} title={title} className="confirm-dialog-modal">
      <div className="confirm-dialog-body">
        <span className="confirm-dialog-icon" aria-hidden="true">
          <AlertTriangle size={22} />
        </span>
        <p>{description}</p>
      </div>
      <div className="modal-actions confirm-dialog-actions">
        <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>
          {cancelLabel}
        </Button>
        <Button type="button" variant="danger" onClick={onConfirm} disabled={busy}>
          {busy ? 'Please wait…' : confirmLabel}
        </Button>
      </div>
    </Modal>
  )
}
