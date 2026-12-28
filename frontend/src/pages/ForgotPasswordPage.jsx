import { ArrowLeft, ArrowRight, KeyRound, MailCheck, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import Brand from '../components/Brand.jsx'
import Button from '../components/ui/Button.jsx'
import TextField from '../components/ui/TextField.jsx'
import { api, getApiError } from '../lib/api.js'

export default function ForgotPasswordPage() {
  const navigate = useNavigate()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const [email, setEmail] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()
    setSubmitting(true)
    setError('')
    const address = new FormData(event.currentTarget).get('email')
    setEmail(address)
    try {
      const { data } = await api.post('/auth/forgot-password', { email: address })
      setResult(data)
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
          <h1>Account access,<br /><span>kept secure.</span></h1>
          <p>Use a time-limited reset token to restore access to your i-Swachh account.</p>
          <div className="auth-aside-foot"><ShieldCheck size={17} /> Reset tokens expire after 15 minutes</div>
        </div>
        <div className="auth-decoration auth-decoration-one" />
        <div className="auth-decoration auth-decoration-two" />
      </aside>
      <section className="auth-main">
        <Link className="auth-mobile-back" to="/login"><ArrowLeft size={16} /> Sign in</Link>
        <div className="auth-form-wrap">
          <span className="auth-icon"><KeyRound size={21} /></span>
          <span className="section-kicker">Account recovery</span>
          <h2>Forgot your password?</h2>
          <p className="auth-intro">Enter your account email to request a secure reset token.</p>
          {error && <div className="auth-error" role="alert">{error}</div>}
          {!result ? (
            <form className="auth-form" onSubmit={handleSubmit}>
              <TextField label="Email address" name="email" type="email" placeholder="you@scet.ac.in" autoComplete="email" maxLength={254} required />
              <Button className="auth-submit" type="submit" size="lg" disabled={submitting}>
                {submitting ? 'Preparing reset…' : 'Request reset'} <ArrowRight size={17} />
              </Button>
            </form>
          ) : (
            <div className="reset-result" role="status">
              <span className="reset-result-icon"><MailCheck size={19} /></span>
              <p>{result.message}</p>
              {result.demoOnly && result.demoResetToken && (
                <div className="demo-reset">
                  <strong>Development demo token</strong>
                  <p>This token is shown only in development. It expires in 15 minutes and can be used once.</p>
                  <code>{result.demoResetToken}</code>
                  <Button
                    className="auth-submit"
                    size="md"
                    onClick={() => navigate('/reset-password', { state: { email, token: result.demoResetToken } })}
                  >
                    Continue to reset <ArrowRight size={15} />
                  </Button>
                </div>
              )}
              {!result.demoResetToken && <p className="reset-production-note">Email delivery is not configured yet. If you need access, contact your campus administrator.</p>}
            </div>
          )}
          <p className="auth-switch"><Link to="/login">Return to sign in</Link></p>
        </div>
      </section>
    </main>
  )
}
