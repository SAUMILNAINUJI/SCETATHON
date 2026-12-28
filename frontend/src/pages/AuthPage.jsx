import { ArrowLeft, ArrowRight, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck } from 'lucide-react'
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

export default function AuthPage() {
  const { t } = useTranslation()
  const isSignup = useLocation().pathname === '/signup'
  const location = useLocation()
  const navigate = useNavigate()
  const { login, register, updateUser } = useAuth()
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [otpStep, setOtpStep] = useState(null) // { mobile, demoOtp, pending }
  const [otpCode, setOtpCode] = useState('')
  const [resendingOtp, setResendingOtp] = useState(false)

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
        toast.success('Welcome to i-Swachh SCET.')
        navigate(location.state?.from || '/app', { replace: true })
      }
    } catch (requestError) {
      setError(getApiError(requestError))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="auth-page">
      <aside className="auth-aside">
        <Link className="auth-back" to="/"><ArrowLeft size={17} /> Back to home</Link>
        <div className="auth-aside-content">
          <Brand inverse />
          <span className="auth-kicker">A community that cares</span>
          <h1>Care for your<br /><span>campus.</span></h1>
          <p>A brighter, healthier SCET starts with each of us. Let's make every shared space feel a little more cared for.</p>
          <div className="auth-aside-foot"><ShieldCheck size={17} /> Secure access for the SCET community</div>
        </div>
        <div className="auth-decoration auth-decoration-one" />
        <div className="auth-decoration auth-decoration-two" />
      </aside>
      <section className="auth-main">
        <div className="auth-top-row">
          <Link className="auth-mobile-back" to="/"><ArrowLeft size={16} /> {t('common.home')}</Link>
          <LanguageSwitcher compact />
        </div>
        <div className="auth-form-wrap">
          <span className="auth-icon"><LockKeyhole size={21} /></span>
          <span className="section-kicker">{isSignup ? t('auth.joinCommunity') : t('auth.welcomeBack')}</span>
          <h2>{isSignup ? t('auth.signUpTitle') : t('auth.signInTitle')}</h2>
          <p className="auth-intro">{isSignup ? t('auth.signUpIntro') : t('auth.signInIntro')}</p>
          {location.state?.notice && <div className="auth-notice" role="status">{location.state.notice}</div>}
          {error && <div className="auth-error" role="alert">{error}</div>}
          {otpStep ? (
            <form
              className="auth-form"
              onSubmit={async (event) => {
                event.preventDefault()
                setSubmitting(true)
                setError('')
                try {
                  const { data: verified } = await api.post('/auth/verify-otp', { mobile: otpStep.mobile, otp: otpCode })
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
                  Demo OTP (local demo only): <strong>{otpStep.demoOtp}</strong>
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
                {submitting ? t('auth.pleaseWait') : 'Verify OTP'} <ArrowRight size={17} />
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
          <form className="auth-form" onSubmit={handleSubmit}>
            {isSignup && (
              <>
                <TextField label={t('auth.fullName')} name="fullName" placeholder="Your name" autoComplete="name" minLength={2} maxLength={100} required />
                <TextField label="Mobile number (10 digits)" name="mobile" type="tel" pattern="[0-9]{10}" maxLength={10} placeholder="9876543210" autoComplete="tel" />
                <SelectField label={t('auth.campusRole')} name="role" defaultValue="student" required>
                  {signupRoles.map((role) => <option value={role.value} key={role.value}>{role.label}</option>)}
                </SelectField>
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
              <span className="field-label">Password</span>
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
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </span>
            </label>
            {!isSignup && <Link className="forgot-link" to="/forgot-password">Forgot password?</Link>}
            <Button className="auth-submit" type="submit" size="lg" disabled={submitting}>
              {submitting ? t('auth.pleaseWait') : isSignup ? t('auth.createAccount') : t('auth.signIn')} <ArrowRight size={17} />
            </Button>
          </form>
          )}
          <p className="auth-switch">
            {isSignup ? t('auth.alreadyHaveAccount') : t('auth.newHere')}{' '}
            <Link to={isSignup ? '/login' : '/signup'} state={location.state}>{isSignup ? t('auth.signIn') : t('auth.createAccount')}</Link>
          </p>
          <div className="auth-secure-note"><Mail size={14} /> {t('auth.secureNote')}</div>
        </div>
      </section>
    </main>
  )
}
