import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api } from '../lib/api.js'
import { applyLanguage } from '../i18n.js'
import { clearUserOfflineData } from '../lib/offlineDb.js'

const AuthContext = createContext(null)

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
          if (data.user?.preferredLanguage) applyLanguage(data.user.preferredLanguage)
        }
      })
      .catch((error) => {
        if (active) {
          setUser(null)
          if (error.response?.status !== 401) {
            setSessionError('Unable to verify your session. Check that the i-Swachh API is running, then try again.')
          }
        }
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
    if (data.user?.preferredLanguage) applyLanguage(data.user.preferredLanguage)
    setSessionError('')
    return data.user
  }, [])

  const register = useCallback(async (details) => {
    const { data } = await api.post('/auth/register', details)
    if (data.status === 'ok' && data.user?.status === 'active') {
      setUser(data.user)
      setSessionError('')
    }
    return data
  }, [])

  const logout = useCallback(async () => {
    const currentId = user?.id
    await api.post('/auth/logout')
    if (currentId) {
      await clearUserOfflineData(currentId).catch(() => {})
    }
    setUser(null)
  }, [user?.id])

  const updateUser = useCallback((nextUser) => setUser(nextUser), [])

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
