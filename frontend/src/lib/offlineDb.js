import Dexie from 'dexie'
import { api, getApiError } from './api.js'

export const offlineDb = new Dexie('iswachh_offline')

offlineDb.version(1).stores({
  cache: 'key, userId, updatedAt',
  queue: '++id, clientRequestId, userId, type, status, createdAt',
})

function cacheKey(userId, name) {
  return `${userId}:${name}`
}

export async function saveUserCache(userId, name, data) {
  if (!userId) return
  await offlineDb.cache.put({
    key: cacheKey(userId, name),
    userId,
    data,
    updatedAt: new Date().toISOString(),
  })
}

export async function loadUserCache(userId, name) {
  if (!userId) return null
  return offlineDb.cache.get(cacheKey(userId, name))
}

export async function clearUserCacheOnly(userId) {
  if (!userId) return
  await offlineDb.cache.where('userId').equals(userId).delete()
}

export async function clearUserOfflineData(userId) {
  if (!userId) {
    await offlineDb.cache.clear()
    await offlineDb.queue.clear()
    return
  }
  await offlineDb.cache.where('userId').equals(userId).delete()
  await offlineDb.queue.where('userId').equals(userId).delete()
}

export function generateClientRequestId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

export async function enqueueOfflineAction({ userId, type, payload, photos = [] }) {
  const clientRequestId = generateClientRequestId()
  const actionAt = new Date().toISOString()
  await offlineDb.queue.add({
    clientRequestId,
    userId,
    type, // 'complaint' | 'task-submit'
    payload,
    photos, // Array of { name, type, blob }
    status: 'pending', // 'pending' | 'failed'
    error: '',
    createdAt: actionAt,
  })
  return clientRequestId
}

export async function getUserQueue(userId) {
  if (!userId) return []
  return offlineDb.queue.where('userId').equals(userId).sortBy('createdAt')
}

export async function discardQueueItem(id) {
  await offlineDb.queue.delete(id)
}

export async function retryQueueItem(id) {
  await offlineDb.queue.update(id, { status: 'pending', error: '' })
}

function buildComplaintFormData(item) {
  const formData = new FormData()
  formData.append('category', item.payload.category)
  formData.append('description', item.payload.description)
  formData.append('resourceId', item.payload.resourceId)
  formData.append('clientRequestId', item.clientRequestId)
  formData.append('actionAt', item.createdAt)
  for (const photo of item.photos || []) {
    formData.append('photos', photo.blob, photo.name || 'photo.jpg')
  }
  return formData
}

function buildTaskSubmitFormData(item) {
  const formData = new FormData()
  formData.append('checklist', JSON.stringify(item.payload.checklist))
  formData.append('remarks', item.payload.remarks || '')
  if (item.payload.hygieneScore !== '' && item.payload.hygieneScore != null) {
    formData.append('hygieneScore', String(item.payload.hygieneScore))
  }
  formData.append('clientRequestId', item.clientRequestId)
  formData.append('actionAt', item.createdAt)
  for (const photo of item.photos || []) {
    const field = photo.stage === 'before' ? 'beforePhotos' : 'afterPhotos'
    formData.append(field, photo.blob, photo.name || 'photo.jpg')
  }
  return formData
}

export async function syncOfflineQueue(currentUserId) {
  if (!currentUserId || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return { synced: 0, failed: 0, authExpired: false }
  }

  // Strictly upload ONLY items belonging to the currently signed-in account
  const items = await offlineDb.queue
    .where('userId')
    .equals(currentUserId)
    .and((item) => item.status === 'pending')
    .sortBy('createdAt')

  let synced = 0
  let failed = 0
  let authExpired = false

  for (const item of items) {
    try {
      if (item.type === 'complaint') {
        await api.post('/complaints', buildComplaintFormData(item), {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
      } else if (item.type === 'task-submit') {
        if (item.payload.qrValue) {
          try {
            await api.post(`/tasks/${item.payload.taskId}/verify-resource`, { qrValue: item.payload.qrValue })
          } catch (verifyError) {
            // Ignore 409/404 if the task was already verified or started on a previous attempt
            if (![409, 404].includes(verifyError.response?.status)) throw verifyError
          }
          try {
            await api.post(`/tasks/${item.payload.taskId}/start`)
          } catch (startError) {
            if (startError.response?.status !== 409) throw startError
          }
        }
        await api.post(`/tasks/${item.payload.taskId}/submit`, buildTaskSubmitFormData(item), {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
      }
      await offlineDb.queue.delete(item.id)
      synced += 1
    } catch (error) {
      if (error.response?.status === 401) {
        authExpired = true
        break
      }
      const message = getApiError(error)
      await offlineDb.queue.update(item.id, { status: 'failed', error: message })
      failed += 1
    }
  }

  return { synced, failed, authExpired }
}
