import { ArrowLeft, ArrowRight, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import Brand from '../components/Brand.jsx'
import Button from '../components/ui/Button.jsx'
import SelectField from '../components/ui/SelectField.jsx'
import TextField from '../components/ui/TextField.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { getApiError } from '../lib/api.js'

const signupRoles = [
  { value: 'student', label: 'Student' },
  { value: 'faculty', label: 'Faculty' },
  { value: 'worker', label: 'Worker · approval required' },
  { value: 'contractor', label: 'Contractor · approval required' },
  { value: 'supervisor', label: 'Supervisor · approval required' },
]

export default function AuthPage() {
  const isSignup = useLocation().pathname === '/signup'
  const location = useLocation()
  const navigate = useNavigate()
  const { login, register } = useAuth()
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setSubmitting(true)

    const formData = new FormData(event.currentTarget)
    const details = Object.fromEntries(formData.entries())

    try {
      if (isSignup) {
        const result = await register(details)
        if (result.status === 'pending') {
          navigate('/login', {
            replace: true,
            state: { notice: 'Your request was submitted. An administrator must approve your account before you can sign in.' },
          })
          return
        }
        toast.success('Your account is ready.')
        navigate('/app', { replace: true })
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
        <Link className="auth-mobile-back" to="/"><ArrowLeft size={16} /> Home</Link>
        <div className="auth-form-wrap">
          <span className="auth-icon"><LockKeyhole size={21} /></span>
          <span className="section-kicker">{isSignup ? 'Join the community' : 'Welcome back'}</span>
          <h2>{isSignup ? 'Create your account' : 'Sign in to i-Swachh'}</h2>
          <p className="auth-intro">{isSignup ? 'Choose your campus role to get started.' : 'Your campus community is just a step away.'}</p>
          {location.state?.notice && <div className="auth-notice" role="status">{location.state.notice}</div>}
          {error && <div className="auth-error" role="alert">{error}</div>}
          <form className="auth-form" onSubmit={handleSubmit}>
            {isSignup && (
              <>
                <TextField label="Full name" name="fullName" placeholder="Your name" autoComplete="name" minLength={2} maxLength={100} required />
                <SelectField label="Campus role" name="role" defaultValue="student" required>
                  {signupRoles.map((role) => <option value={role.value} key={role.value}>{role.label}</option>)}
                </SelectField>
              </>
            )}
            <TextField
              label="Email address"
              name="email"
              type="email"
              placeholder="you@scet.ac.in"
              autoComplete="email"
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
              {submitting ? 'Please wait…' : isSignup ? 'Create account' : 'Sign in'} <ArrowRight size={17} />
            </Button>
          </form>
          <p className="auth-switch">
            {isSignup ? 'Already have an account?' : 'New to i-Swachh?'}{' '}
            <Link to={isSignup ? '/login' : '/signup'}>{isSignup ? 'Sign in' : 'Create an account'}</Link>
          </p>
          <div className="auth-secure-note"><Mail size={14} /> Passwords are securely hashed. Sessions use HTTP-only cookies.</div>
        </div>
      </section>
    </main>
  )
}
