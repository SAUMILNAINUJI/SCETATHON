import {
  ArrowRight,
  BadgeCheck,
  BarChart3,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  GraduationCap,
  HardHat,
  Menu,
  QrCode,
  ShieldCheck,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import Brand from '../components/Brand.jsx'
import Button from '../components/ui/Button.jsx'
import LanguageSwitcher from '../components/ui/LanguageSwitcher.jsx'

const features = [
  {
    icon: QrCode,
    title: 'QR-verified cleaning',
    text: 'Workers scan location QR codes before starting and submit before/after photo proof.',
    tone: 'emerald',
  },
  {
    icon: CalendarClock,
    title: 'Recurring schedules',
    text: 'Configure daily, weekly, or custom cleaning frequencies with automated task generation.',
    tone: 'teal',
  },
  {
    icon: ClipboardCheck,
    title: 'Complaint tracking',
    text: 'Students and faculty report issues with photos and track status through resolution.',
    tone: 'blue',
  },
  {
    icon: ShieldCheck,
    title: 'Supervisor verification',
    text: 'Approve, reject, or request re-cleans with a permanent audit trail per location.',
    tone: 'emerald',
  },
  {
    icon: BarChart3,
    title: 'Hygiene heatmap',
    text: 'Monitor live 0–100 cleanliness scores across buildings, blocks, and facilities.',
    tone: 'teal',
  },
  {
    icon: FileSpreadsheet,
    title: 'PDF & Excel exports',
    text: 'Generate operational, complaint, and staff performance reports in one click.',
    tone: 'blue',
  },
]

const roleCards = [
  { icon: ShieldCheck, role: 'Admin', summary: 'Resources, schedules, staff & reports' },
  { icon: ClipboardCheck, role: 'Supervisor', summary: 'Verify submissions & audit history' },
  { icon: Building2, role: 'Contractor', summary: 'Assign workers & track team output' },
  { icon: HardHat, role: 'Worker', summary: 'Scan QR, clean & upload photo proof' },
  { icon: GraduationCap, role: 'Student', summary: 'Report issues & rate resolutions' },
  { icon: BadgeCheck, role: 'Faculty', summary: 'Flag classroom & lab hygiene needs' },
]

const previewBlocks = [
  { name: 'Academic Block A', score: 92, tone: 'good' },
  { name: 'Computer Lab 102', score: 88, tone: 'good' },
  { name: 'Student Centre', score: 74, tone: 'fair' },
]

export default function LandingPage({ onLogin, onSignup, onExplore }) {
  const { t } = useTranslation()
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <main className="landing-v2">
      <header className="site-header-v2">
        <div className="landing-container nav-inner-v2">
          <a className="brand-link" href="#home" aria-label="i-Swachh SCET home"><Brand /></a>
          <button
            className="mobile-menu-button"
            type="button"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          <nav className={`site-nav-v2 ${menuOpen ? 'site-nav-v2-open' : ''}`} aria-label="Main navigation">
            <a href="#features" onClick={() => setMenuOpen(false)}>Features</a>
            <a href="#roles" onClick={() => setMenuOpen(false)}>Roles</a>
            <LanguageSwitcher compact />
            <button className="nav-login-v2" type="button" onClick={onLogin}>{t('landing.login')}</button>
            <Button size="sm" onClick={onSignup}>{t('landing.getStarted')} <ArrowRight size={14} /></Button>
          </nav>
        </div>
      </header>

      <section className="hero-v2" id="home">
        <div className="hero-grid-bg" aria-hidden="true" />
        <div className="landing-container hero-v2-grid">
          <div className="hero-v2-copy">
            <h1>Campus hygiene, managed clearly.</h1>
            <p>
              Track cleaning schedules, verify work with QR and photos, and resolve complaints across SCET in one place.
            </p>
            <div className="hero-v2-actions">
              <Button size="lg" onClick={onExplore}>
                Open workspace <ArrowRight size={16} />
              </Button>
              <Button size="lg" variant="outline" onClick={onLogin}>
                {t('landing.login')}
              </Button>
            </div>
            <div className="hero-v2-stats">
              <div><strong>6</strong><span>Campus roles</span></div>
              <div><strong>QR + Photo</strong><span>Task verification</span></div>
              <div><strong>Real-time</strong><span>Hygiene scores</span></div>
            </div>
          </div>

          <div className="hero-preview-shell" aria-hidden="true">
            <div className="hero-preview-card">
              <div className="preview-window-bar">
                <div className="preview-dots"><i /><i /><i /></div>
                <span>i-Swachh SCET · Dashboard</span>
                <span className="preview-live-pill"><b /> Live</span>
              </div>
              <div className="preview-kpi-row">
                <div className="preview-kpi">
                  <small>Hygiene score</small>
                  <strong>91%</strong>
                </div>
                <div className="preview-kpi">
                  <small>Tasks done</small>
                  <strong>42</strong>
                </div>
                <div className="preview-kpi">
                  <small>Open reports</small>
                  <strong>2</strong>
                </div>
              </div>
              <div className="preview-section">
                <div className="preview-section-title">Block cleanliness</div>
                <div className="preview-bars">
                  {previewBlocks.map((block) => (
                    <div className="preview-bar-row" key={block.name}>
                      <div>
                        <span>{block.name}</span>
                        <b>{block.score}%</b>
                      </div>
                      <div className="preview-track">
                        <i className={`preview-fill-${block.tone}`} style={{ width: `${block.score}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="preview-activity">
                <CheckCircle2 size={15} />
                <span>Ground floor washroom verified · QR SCET-WSH-A-G-01</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="landing-section" id="features">
        <div className="landing-container">
          <div className="landing-section-head">
            <h2>Core capabilities</h2>
          </div>
          <div className="features-grid-v2">
            {features.map((feature) => {
              const Icon = feature.icon
              return (
                <article className="feature-card-v2" key={feature.title}>
                  <span className={`feature-icon-v2 ql-tone-${feature.tone}`}>
                    <Icon size={19} />
                  </span>
                  <h3>{feature.title}</h3>
                  <p>{feature.text}</p>
                </article>
              )
            })}
          </div>
        </div>
      </section>

      <section className="landing-section landing-section-alt" id="roles">
        <div className="landing-container">
          <div className="landing-section-head landing-section-head-row">
            <h2>Built for every campus role</h2>
            <Button variant="outline" size="sm" onClick={onLogin}>
              Quick login <ArrowRight size={14} />
            </Button>
          </div>
          <div className="roles-grid-v2">
            {roleCards.map((item) => {
              const Icon = item.icon
              return (
                <button
                  type="button"
                  className="role-card-v2"
                  key={item.role}
                  onClick={onLogin}
                >
                  <span className="role-card-icon-v2"><Icon size={18} /></span>
                  <span>
                    <b>{item.role}</b>
                    <small>{item.summary}</small>
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      </section>

      <footer className="site-footer-v2">
        <div className="landing-container footer-inner-v2">
          <Brand inverse />
          <div className="footer-links-v2">
            <a href="#home">Home</a>
            <a href="#features">Features</a>
            <a href="#roles">Roles</a>
            <button type="button" onClick={onLogin}>Log in</button>
          </div>
          <button
            type="button"
            className="footer-top-v2"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          >
            Back to top ↑
          </button>
        </div>
      </footer>
    </main>
  )
}
