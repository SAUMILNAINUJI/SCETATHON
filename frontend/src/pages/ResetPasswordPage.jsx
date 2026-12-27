import { ArrowLeft, ArrowRight, KeyRound } from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import Brand from '../components/Brand.jsx'
import Button from '../components/ui/Button.jsx'
import TextField from '../components/ui/TextField.jsx'
import { api, getApiError } from '../lib/api.js'

export default function ResetPasswordPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()
    setSubmitting(true)
    setError('')
    const details = Object.fromEntries(new FormData(event.currentTarget).entries())
    try {
      await api.post('/auth/reset-password', details)
      toast.success('Password reset. Sign in with your new password.')
      navigate('/login', { replace: true })
    } catch (requestError) {
      setError(getApiError(requestError))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="auth-page">
      <aside className="auth-aside">
        <Link className="auth-back" to="/login"><ArrowLeft size={17} /> Back to sign in</Link>
        <div className="auth-aside-content">
          <Brand inverse />
          <span className="auth-kicker">A community that cares</span>
          <h1>A fresh start<br /><span>for your account.</span></h1>
          <p>Choose a new password to securely restore access to your campus account.</p>
        </div>
        <div className="auth-decoration auth-decoration-one" />
        <div className="auth-decoration auth-decoration-two" />
      </aside>
      <section className="auth-main">
        <Link className="auth-mobile-back" to="/login"><ArrowLeft size={16} /> Sign in</Link>
        <div className="auth-form-wrap">
          <span className="auth-icon"><KeyRound size={21} /></span>
          <span className="section-kicker">Secure reset</span>
          <h2>Set a new password</h2>
          <p className="auth-intro">Reset tokens are single-use and expire after 15 minutes.</p>
          {error && <div className="auth-error" role="alert">{error}</div>}
          <form className="auth-form" onSubmit={handleSubmit}>
            <TextField label="Email address" name="email" type="email" placeholder="you@scet.ac.in" defaultValue={location.state?.email || ''} autoComplete="email" maxLength={254} required />
            <TextField label="Reset token" name="token" placeholder="Paste your reset token" defaultValue={location.state?.token || ''} minLength={64} maxLength={64} required />
            <TextField label="New password" name="newPassword" type="password" placeholder="At least 10 characters" minLength={10} maxLength={72} autoComplete="new-password" required />
            <Button className="auth-submit" type="submit" size="lg" disabled={submitting}>
              {submitting ? 'Updating password…' : 'Reset password'} <ArrowRight size={17} />
            </Button>
          </form>
          <p className="auth-switch"><Link to="/login">Return to sign in</Link></p>
        </div>
      </section>
    </main>
  )
}
