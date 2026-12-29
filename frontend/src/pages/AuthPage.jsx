import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Building2,
  ClipboardCheck,
  Eye,
  EyeOff,
  GraduationCap,
  HardHat,
  Loader2,
  LockKeyhole,
  QrCode,
  ShieldCheck,
  BarChart3,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import Brand from '../components/Brand.jsx'
import Button from '../components/ui/Button.jsx'
import LanguageSwitcher from '../components/ui/LanguageSwitcher.jsx'
import SelectField from '../components/ui/SelectField.jsx'
import TextField from '../components/ui/TextField.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { api, getApiError } from '../lib/api.js'

const signupRoles = [
  { value: 'student', label: 'Student' },
  { value: 'faculty', label: 'Faculty' },
  { value: 'worker', label: 'Worker · approval required' },
  { value: 'contractor', label: 'Contractor · approval required' },
  { value: 'supervisor', label: 'Supervisor · approval required' },
]

const QUICK_LOGIN_ROLES = [
  {
    role: 'admin',
    label: 'Admin',
    email: 'admin@iswachh.test',
    icon: ShieldCheck,
    tone: 'emerald',
  },
  {
    role: 'supervisor',
    label: 'Supervisor',
    email: 'supervisor@iswachh.test',
    icon: ClipboardCheck,
    tone: 'teal',
  },
  {
    role: 'contractor',
    label: 'Contractor',
    email: 'contractor@iswachh.test',
    icon: Building2,
    tone: 'blue',
  },
  {
    role: 'worker',
    label: 'Worker',
    email: 'worker@iswachh.test',
    icon: HardHat,
    tone: 'amber',
  },
  {
    role: 'student',
    label: 'Student',
    email: 'student@iswachh.test',
    icon: GraduationCap,
    tone: 'indigo',
  },
  {
    role: 'faculty',
    label: 'Faculty',
    email: 'faculty@iswachh.test',
    icon: BadgeCheck,
    tone: 'slate',
  },
]

const DEMO_PASSWORD = import.meta.env.VITE_DEMO_PASSWORD || 'CampusDemo@2026'

const asideHighlights = [
  { icon: QrCode, label: 'QR-verified cleaning workflows' },
  { icon: ClipboardCheck, label: 'Photo evidence & complaint tracking' },
  { icon: BarChart3, label: 'Live block-level hygiene analytics' },
]

export default function AuthPage() {
  const { t } = useTranslation()
  const location = useLocation()
  const isSignup = location.pathname === '/signup'
  const navigate = useNavigate()
  const { login, register, updateUser } = useAuth()
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [quickRole, setQuickRole] = useState('')
  const [error, setError] = useState('')
  const [otpStep, setOtpStep] = useState(null)
  const [otpCode, setOtpCode] = useState('')
  const [resendingOtp, setResendingOtp] = useState(false)

  async function handleQuickLogin(account) {
    setError('')
    setQuickRole(account.role)
    setSubmitting(true)
    try {
      await login({ email: account.email, password: DEMO_PASSWORD })
      toast.success(`Signed in as ${account.label}.`)
      navigate(location.state?.from || '/app', { replace: true })
    } catch (requestError) {
      setError(getApiError(requestError))
    } finally {
      setQuickRole('')
      setSubmitting(false)
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setSubmitting(true)

    const formData = new FormData(event.currentTarget)
    const details = Object.fromEntries(formData.entries())

    try {
      if (isSignup) {
        const result = await register(details)
        const mobileVal = typeof details.mobile === 'string' ? details.mobile.trim() : ''
        if (result.status === 'otp-required' || (mobileVal && /^[0-9]{10}$/.test(mobileVal))) {
          const { data: otpData } = await api.post('/auth/request-otp', { mobile: mobileVal })
          setOtpStep({
            mobile: mobileVal,
            demoOtp: otpData.demoOtp || '',
            pending: result.user?.status === 'pending',
          })
          toast.success('OTP sent. Verify your mobile number.')
          return
        }
        if (result.status === 'pending') {
          navigate('/login', {
            replace: true,
            state: { notice: 'Your request was submitted. An administrator must approve your account before you can sign in.' },
          })
          return
        }
        toast.success('Your account is ready.')
        navigate(location.state?.from || '/app', { replace: true })
      } else {
        await login(details)
        toast.success('Signed in to i-Swachh SCET.')
        navigate(location.state?.from || '/app', { replace: true })
      }
    } catch (requestError) {
      setError(getApiError(requestError))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="auth-page-v2">
      <aside className="auth-aside-v2">
        <div className="auth-aside-grid" aria-hidden="true" />
        <div className="auth-aside-top">
          <Link className="auth-back-v2" to="/">
            <ArrowLeft size={16} /> Back to home
          </Link>
        </div>
        <div className="auth-aside-body">
          <Brand inverse />
          <h1>Campus hygiene, managed clearly.</h1>
          <ul className="auth-highlights">
            {asideHighlights.map(({ icon: Icon, label }) => (
              <li key={label}>
                <span><Icon size={16} /></span>
                {label}
              </li>
            ))}
          </ul>
        </div>
        <div className="auth-aside-footer">
          <ShieldCheck size={15} /> HTTP-only session authentication
        </div>
      </aside>

      <section className="auth-main-v2">
        <div className="auth-main-topbar">
          <Link className="auth-mobile-back-v2" to="/">
            <ArrowLeft size={16} /> {t('common.home')}
          </Link>
          <LanguageSwitcher compact />
        </div>

        <div className="auth-card-v2">
          <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
            <Link
              to="/login"
              state={location.state}
              role="tab"
              aria-selected={!isSignup}
              className={`auth-tab ${!isSignup ? 'auth-tab-active' : ''}`}
            >
              {t('auth.signIn')}
            </Link>
            <Link
              to="/signup"
              state={location.state}
              role="tab"
              aria-selected={isSignup}
              className={`auth-tab ${isSignup ? 'auth-tab-active' : ''}`}
            >
              {t('auth.createAccount')}
            </Link>
          </div>

          <div className="auth-card-head">
            <span className="auth-card-icon"><LockKeyhole size={18} /></span>
            <div>
              <h2>{isSignup ? t('auth.signUpTitle') : t('auth.signInTitle')}</h2>
            </div>
          </div>

          {location.state?.notice && (
            <div className="auth-notice" role="status">{location.state.notice}</div>
          )}
          {error && <div className="auth-error" role="alert">{error}</div>}

          {otpStep ? (
            <form
              className="auth-form-v2"
              onSubmit={async (event) => {
                event.preventDefault()
                setSubmitting(true)
                setError('')
                try {
                  const { data: verified } = await api.post('/auth/verify-otp', {
                    mobile: otpStep.mobile,
                    otp: otpCode,
                  })
                  toast.success('Mobile number verified.')
                  if (otpStep.pending || verified.user?.status !== 'active') {
                    navigate('/login', { replace: true, state: { notice: t('auth.pendingNotice') } })
                  } else {
                    updateUser(verified.user)
                    navigate(location.state?.from || '/app', { replace: true })
                  }
                } catch (requestError) {
                  setError(getApiError(requestError))
                } finally {
                  setSubmitting(false)
                }
              }}
            >
              {otpStep.demoOtp && (
                <div className="auth-notice" role="status">
                  Demo OTP (local only): <strong>{otpStep.demoOtp}</strong>
                </div>
              )}
              <TextField
                label="Enter 6-digit OTP"
                name="otp"
                value={otpCode}
                onChange={(event) => setOtpCode(event.target.value)}
                pattern="[0-9]{6}"
                maxLength={6}
                placeholder="123456"
                required
              />
              <Button className="auth-submit" type="submit" size="lg" disabled={submitting}>
                {submitting ? t('auth.pleaseWait') : 'Verify OTP'} <ArrowRight size={16} />
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={resendingOtp || submitting}
                onClick={async () => {
                  setResendingOtp(true)
                  setError('')
                  try {
                    const { data: otpData } = await api.post('/auth/request-otp', { mobile: otpStep.mobile })
                    setOtpStep((prev) => ({ ...prev, demoOtp: otpData.demoOtp || '' }))
                    setOtpCode('')
                    toast.success('A new OTP has been sent.')
                  } catch (requestError) {
                    setError(getApiError(requestError))
                  } finally {
                    setResendingOtp(false)
                  }
                }}
              >
                {resendingOtp ? 'Sending…' : 'Resend OTP'}
              </Button>
            </form>
          ) : (
            <form className="auth-form-v2" onSubmit={handleSubmit}>
              {isSignup && (
                <>
                  <TextField
                    label={t('auth.fullName')}
                    name="fullName"
                    placeholder="Your name"
                    autoComplete="name"
                    minLength={2}
                    maxLength={100}
                    required
                  />
                  <div className="auth-form-row-v2">
                    <TextField
                      label="Mobile (10 digits)"
                      name="mobile"
                      type="tel"
                      pattern="[0-9]{10}"
                      maxLength={10}
                      placeholder="9876543210"
                      autoComplete="tel"
                    />
                    <SelectField label={t('auth.campusRole')} name="role" defaultValue="student" required>
                      {signupRoles.map((role) => (
                        <option value={role.value} key={role.value}>{role.label}</option>
                      ))}
                    </SelectField>
                  </div>
                </>
              )}

              <TextField
                label={isSignup ? t('auth.email') : 'Email or 10-digit mobile'}
                name="email"
                type={isSignup ? 'email' : 'text'}
                placeholder={isSignup ? 'you@scet.ac.in' : 'you@scet.ac.in or 9876543210'}
                autoComplete="username"
                maxLength={254}
                required
              />

              <label className="field" htmlFor="auth-password">
                <span className="auth-password-label">
                  <span className="field-label">Password</span>
                  {!isSignup && <Link className="forgot-link-v2" to="/forgot-password">Forgot password?</Link>}
                </span>
                <span className="password-wrap">
                  <input
                    className="input"
                    id="auth-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="At least 10 characters"
                    minLength={10}
                    maxLength={72}
                    autoComplete={isSignup ? 'new-password' : 'current-password'}
                    required
                  />
                  <button
                    className="password-toggle"
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </span>
              </label>

              <Button className="auth-submit" type="submit" size="lg" disabled={submitting}>
                {submitting && !quickRole ? (
                  <><Loader2 size={16} className="spin-icon" /> {t('auth.pleaseWait')}</>
                ) : (
                  <>{isSignup ? t('auth.createAccount') : t('auth.signIn')} <ArrowRight size={16} /></>
                )}
              </Button>
            </form>
          )}

          {!isSignup && !otpStep && (
            <div className="quick-login-section">
              <div className="quick-login-divider">
                <span>Quick login</span>
              </div>
              <div className="quick-login-grid">
                {QUICK_LOGIN_ROLES.map((account) => {
                  const Icon = account.icon
                  const isLoading = quickRole === account.role
                  return (
                    <button
                      key={account.role}
                      type="button"
                      className="quick-login-btn"
                      disabled={submitting}
                      onClick={() => handleQuickLogin(account)}
                    >
                      <span className={`quick-login-icon ql-tone-${account.tone}`}>
                        {isLoading ? <Loader2 size={16} className="spin-icon" /> : <Icon size={16} />}
                      </span>
                      <span className="quick-login-text">
                        <b>{account.label}</b>
                        <small>{account.email}</small>
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      </section>
    </main>
  )
}
