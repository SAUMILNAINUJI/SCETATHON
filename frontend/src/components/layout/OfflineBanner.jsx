import { useCallback, useEffect, useState } from 'react'
import { Download, RefreshCw, Trash2, WifiOff, AlertTriangle } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '../../context/AuthContext.jsx'
import {
  discardQueueItem,
  getUserQueue,
  retryQueueItem,
  syncOfflineQueue,
} from '../../lib/offlineDb.js'
import Button from '../ui/Button.jsx'

export default function OfflineBanner() {
  const { user } = useAuth()
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine))
  const [queue, setQueue] = useState([])
  const [syncing, setSyncing] = useState(false)
  const [installPrompt, setInstallPrompt] = useState(null)

  const refreshQueue = useCallback(async () => {
    if (!user?.id) {
      setQueue([])
      return
    }
    try {
      const items = await getUserQueue(user.id)
      setQueue(items)
    } catch {
      // Ignore IndexedDB unavailability
    }
  }, [user?.id])

  const handleSync = useCallback(async () => {
    if (!user?.id || syncing || !navigator.onLine) return
    setSyncing(true)
    try {
      const result = await syncOfflineQueue(user.id)
      await refreshQueue()
      if (result.authExpired) {
        toast.warning('Your session expired. Sign in again to upload saved items.')
      } else if (result.synced > 0) {
        toast.success('Saved offline items uploaded.')
      } else if (result.failed > 0) {
        toast.error('Some saved items could not be uploaded. Check the reason below.')
      }
    } finally {
      setSyncing(false)
    }
  }, [user?.id, syncing, refreshQueue])

  useEffect(() => {
    const onOnline = () => {
      setOnline(true)
      handleSync()
    }
    const onOffline = () => setOnline(false)
    const onQueueChange = () => refreshQueue()
    const onBeforeInstall = (event) => {
      event.preventDefault()
      setInstallPrompt(event)
    }

    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    window.addEventListener('iswachh-queue-updated', onQueueChange)
    window.addEventListener('beforeinstallprompt', onBeforeInstall)

    refreshQueue()
    if (navigator.onLine && user?.id) {
      handleSync()
    }

    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('iswachh-queue-updated', onQueueChange)
      window.removeEventListener('beforeinstallprompt', onBeforeInstall)
    }
  }, [user?.id, refreshQueue, handleSync])

  async function handleInstall() {
    if (!installPrompt) return
    installPrompt.prompt()
    await installPrompt.userChoice
    setInstallPrompt(null)
  }

  async function handleRetry(id) {
    await retryQueueItem(id)
    await refreshQueue()
    await handleSync()
  }

  async function handleDiscard(id) {
    await discardQueueItem(id)
    await refreshQueue()
    toast.success('Saved item removed.')
  }

  const pendingCount = queue.filter((item) => item.status === 'pending').length
  const failedItems = queue.filter((item) => item.status === 'failed')

  if (online && queue.length === 0 && !installPrompt) return null

  return (
    <div className="offline-banner-stack" role="status" aria-live="polite">
      {!online && (
        <div className="offline-banner offline-banner-warn">
          <WifiOff size={16} aria-hidden="true" />
          <span>You are offline. Saved data is shown. New reports and tasks are saved on your phone.</span>
        </div>
      )}

      {pendingCount > 0 && (
        <div className="offline-banner offline-banner-pending">
          <span>{pendingCount} saved item(s) waiting to upload.</span>
          <Button
            size="sm"
            variant="outline"
            disabled={!online || syncing}
            onClick={handleSync}
          >
            <RefreshCw size={14} className={syncing ? 'spin-icon' : ''} />
            {syncing ? 'Syncing…' : 'Sync now'}
          </Button>
        </div>
      )}

      {failedItems.map((item) => (
        <div key={item.id} className="offline-banner offline-banner-error">
          <div className="offline-banner-error-copy">
            <AlertTriangle size={15} aria-hidden="true" />
            <span>{item.error || 'Could not upload saved item.'}</span>
          </div>
          <div className="offline-banner-actions">
            <Button size="sm" variant="outline" disabled={!online || syncing} onClick={() => handleRetry(item.id)}>
              Retry
            </Button>
            <Button size="sm" variant="danger" onClick={() => handleDiscard(item.id)}>
              <Trash2 size={13} /> Discard
            </Button>
          </div>
        </div>
      ))}

      {installPrompt && (
        <div className="offline-banner offline-banner-install">
          <span>Install i-Swachh on your phone for quick offline access.</span>
          <Button size="sm" onClick={handleInstall}>
            <Download size={14} /> Install app
          </Button>
        </div>
      )}
    </div>
  )
}
