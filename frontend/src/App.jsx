import { lazy, Suspense, useEffect } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { Toaster } from 'sonner'
import { useAuth } from './context/AuthContext.jsx'
import LandingPage from './pages/LandingPage.jsx'

const AuthPage = lazy(() => import('./pages/AuthPage.jsx'))
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage.jsx'))
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage.jsx'))
const DashboardPage = lazy(() => import('./pages/DashboardPage.jsx'))

function LoadingPage() {
  return <main className="app-loading" role="status">Loading i-Swachh...</main>
}

function ProtectedRoute({ children, roles }) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) return <LoadingPage />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (roles && !roles.includes(user.role)) return <Navigate to="/app" replace />
  return children
}

function PublicRoute({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <LoadingPage />
  return user ? <Navigate to="/app" replace /> : children
}

function LandingRoute() {
  const navigate = useNavigate()
  return (
    <LandingPage
      onLogin={() => navigate('/login')}
      onSignup={() => navigate('/signup')}
      onExplore={() => navigate('/app')}
    />
  )
}

export default function App() {
  const { sessionError } = useAuth()

  useEffect(() => {
    if (sessionError) toast.error(sessionError)
  }, [sessionError])

  return (
    <>
      <Toaster position="top-right" richColors />
      <Suspense fallback={<LoadingPage />}>
        <Routes>
          <Route path="/" element={<LandingRoute />} />
          <Route path="/login" element={<PublicRoute><AuthPage /></PublicRoute>} />
          <Route path="/signup" element={<PublicRoute><AuthPage /></PublicRoute>} />
          <Route path="/forgot-password" element={<PublicRoute><ForgotPasswordPage /></PublicRoute>} />
          <Route path="/reset-password" element={<PublicRoute><ResetPasswordPage /></PublicRoute>} />
          <Route path="/app/*" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </>
  )
}
