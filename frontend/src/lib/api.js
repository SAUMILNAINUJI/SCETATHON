import axios from 'axios'
import i18n from '../i18n.js'

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
})

export function getApiError(error) {
  const code = error.response?.data?.code
  const message = error.response?.data?.message
  if (code && code !== 'REQUEST_FAILED' && i18n.exists(`errors.${code}`)) {
    return i18n.t(`errors.${code}`)
  }
  return message || i18n.t('errors.REQUEST_FAILED')
}
