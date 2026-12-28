import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api } from '../lib/api.js'
import { applyLanguage } from '../i18n.js'
import { clearUserCacheOnly, clearUserOfflineData } from '../lib/offlineDb.js'

const LAST_USER_KEY = 'iswachh-last-user'
const AuthContext = createContext(null)

function saveLastUser(user) {
  try {
    if (user) {
      localStorage.setItem(LAST_USER_KEY, JSON.stringify({
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        mobile: user.mobile || null,
        role: user.role,
        status: user.status,
        preferredLanguage: user.preferredLanguage || 'en',
      }))
    } else {
      localStorage.removeItem(LAST_USER_KEY)
    }
  } catch {
    // Ignore storage errors
  }
}

function loadLastUser() {
  try {
    const raw = localStorage.getItem(LAST_USER_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [sessionError, setSessionError] = useState('')
  const [sessionRetry, setSessionRetry] = useState(0)

  useEffect(() => {
    let active = true
    api.get('/auth/me')
      .then(({ data }) => {
        if (active) {
          setUser(data.user)
          saveLastUser(data.user)
          if (data.user?.preferredLanguage) applyLanguage(data.user.preferredLanguage)
          setSessionError('')
        }
      })
      .catch((error) => {
        if (!active) return
        if (error.response?.status === 401) {
          saveLastUser(null)
          setUser(null)
          setSessionError('')
          return
        }
        // Network error / offline: fall back to last signed-in user's public profile
        const cachedUser = loadLastUser()
        if (!error.response && cachedUser?.id) {
          setUser(cachedUser)
          if (cachedUser.preferredLanguage) applyLanguage(cachedUser.preferredLanguage)
          setSessionError('')
          return
        }
        setUser(null)
        setSessionError('Unable to verify your session. Check that the i-Swachh API is running, then try again.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [sessionRetry])

  const retrySession = useCallback(() => {
    setSessionError('')
    setLoading(true)
    setSessionRetry((attempt) => attempt + 1)
  }, [])

  const login = useCallback(async (credentials) => {
    const { data } = await api.post('/auth/login', credentials)
    setUser(data.user)
    saveLastUser(data.user)
    if (data.user?.preferredLanguage) applyLanguage(data.user.preferredLanguage)
    setSessionError('')
    return data.user
  }, [])

  const register = useCallback(async (details) => {
    const { data } = await api.post('/auth/register', details)
    if (data.status === 'ok' && data.user?.status === 'active') {
      setUser(data.user)
      saveLastUser(data.user)
      setSessionError('')
    }
    return data
  }, [])

  const logout = useCallback(async ({ discardQueue = false } = {}) => {
    const currentId = user?.id
    try {
      await api.post('/auth/logout')
    } catch {
      // Allow local sign-out even if network is unavailable
    }
    saveLastUser(null)
    if (currentId) {
      if (discardQueue) {
        await clearUserOfflineData(currentId).catch(() => {})
      } else {
        await clearUserCacheOnly(currentId).catch(() => {})
      }
    }
    setUser(null)
  }, [user?.id])

  const updateUser = useCallback((nextUser) => {
    setUser(nextUser)
    saveLastUser(nextUser)
  }, [])

  const value = useMemo(
    () => ({ user, loading, sessionError, login, register, logout, updateUser, retrySession }),
    [user, loading, sessionError, login, register, logout, updateUser, retrySession],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within AuthProvider.')
  return context
}
