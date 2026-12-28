import { lazy, Suspense, useEffect } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Toaster, toast } from 'sonner'
import Brand from './components/Brand.jsx'
import { useAuth } from './context/AuthContext.jsx'
import LandingPage from './pages/LandingPage.jsx'

const AuthPage = lazy(() => import('./pages/AuthPage.jsx'))
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage.jsx'))
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage.jsx'))
const DashboardPage = lazy(() => import('./pages/DashboardPage.jsx'))

function LoadingPage() {
  return <main className="app-loading" role="status">Loading i-Swachh...</main>
}

function ServerUnavailable({ onRetry }) {
  return (
    <main className="server-unavailable">
      <section className="server-unavailable-card" aria-labelledby="server-unavailable-title">
        <Brand />
        <div>
          <h1 id="server-unavailable-title">Server not reachable</h1>
          <p>The i-Swachh server could not be reached. Check the connection and try again.</p>
          <button type="button" onClick={onRetry}>Retry</button>
        </div>
      </section>
    </main>
  )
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
  const location = useLocation()
  if (loading) return <LoadingPage />
  const from = typeof location.state?.from === 'string' && location.state.from.startsWith('/')
    ? location.state.from
    : '/app'
  return user ? <Navigate to={from} replace /> : children
}

function ReportRedirect() {
  const { resourceId } = useParams()
  return <Navigate to={`/app/complaints?resource=${encodeURIComponent(resourceId || '')}`} replace />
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
  const { sessionError, retrySession } = useAuth()

  useEffect(() => {
    if (sessionError) toast.error(sessionError)
  }, [sessionError])

  if (sessionError) {
    return (
      <>
        <Toaster position="top-right" richColors />
        <ServerUnavailable onRetry={retrySession} />
      </>
    )
  }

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
          <Route path="/r/:resourceId" element={<ProtectedRoute><ReportRedirect /></ProtectedRoute>} />
          <Route path="/app/*" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </>
  )
}
