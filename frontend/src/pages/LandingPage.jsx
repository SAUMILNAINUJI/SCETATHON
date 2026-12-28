import { motion } from 'framer-motion'
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Check,
  ClipboardCheck,
  HeartHandshake,
  Leaf,
  Menu,
  Recycle,
  ShieldCheck,
  Sparkles,
  Waves,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import Brand from '../components/Brand.jsx'
import Button from '../components/ui/Button.jsx'
import LanguageSwitcher from '../components/ui/LanguageSwitcher.jsx'

const principles = [
  {
    icon: ClipboardCheck,
    title: 'One connected campus',
    text: 'A shared foundation for healthier spaces, better visibility, and accountable care.',
  },
  {
    icon: HeartHandshake,
    title: 'People at the centre',
    text: 'Designed to bring students and campus teams together around everyday wellbeing.',
  },
  {
    icon: Recycle,
    title: 'Built for a better tomorrow',
    text: 'A thoughtful step towards cleaner habits and more sustainable campus living.',
  },
]

export default function LandingPage({ onLogin, onSignup, onExplore }) {
  const { t } = useTranslation()
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <main>
      <header className="site-header">
        <div className="container nav-inner">
          <a className="brand-link" href="#home" aria-label="i-Swachh SCET home"><Brand /></a>
          <button
            className="mobile-menu-button"
            type="button"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(!menuOpen)}
          >
            <Menu size={21} />
          </button>
          <nav className={`site-nav ${menuOpen ? 'site-nav-open' : ''}`} aria-label="Main navigation">
            <a href="#features" onClick={() => setMenuOpen(false)}>{t('landing.ourApproach')}</a>
            <a href="#impact" onClick={() => setMenuOpen(false)}>{t('landing.why')}</a>
            <LanguageSwitcher compact />
            <button className="nav-login" type="button" onClick={onLogin}>{t('landing.login')}</button>
            <Button size="sm" onClick={onSignup}>{t('landing.getStarted')} <ArrowRight size={15} /></Button>
          </nav>
        </div>
      </header>

      <section className="hero-section" id="home">
        <div className="hero-orb hero-orb-one" />
        <div className="hero-orb hero-orb-two" />
        <div className="container hero-grid">
          <motion.div
            className="hero-copy"
            initial={{ opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65 }}
          >
            <span className="eyebrow"><span className="eyebrow-dot" /> {t('landing.eyebrow')}</span>
            <h1>{t('landing.headline')}</h1>
            <p className="hero-description">
              {t('landing.description')}
            </p>
            <div className="hero-actions">
              <Button size="lg" onClick={onExplore}>{t('landing.exploreDemo')} <ArrowRight size={17} /></Button>
              <a className="text-link" href="#features">{t('landing.discoverApproach')} <ArrowDown size={15} /></a>
            </div>
            <div className="hero-note">
              <span className="note-icon"><ShieldCheck size={16} /></span>
              <span>{t('landing.designedFor')}</span>
            </div>
          </motion.div>

          <motion.div
            className="hero-art-wrap"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.15 }}
          >
            <div className="hero-art">
              <div className="art-sun" />
              <div className="art-cloud cloud-one" />
              <div className="art-cloud cloud-two" />
              <div className="art-building building-back"><span /><span /><span /><span /></div>
              <div className="art-building building-front"><span /><span /><span /><span /><span /><span /></div>
              <div className="art-ground" />
              <div className="art-tree tree-one"><i /><b /></div>
              <div className="art-tree tree-two"><i /><b /></div>
              <div className="art-path" />
              <div className="art-chip chip-top"><span className="chip-icon"><Sparkles size={15} /></span><span><b>Campus care</b><small>Starts with all of us</small></span></div>
              <div className="art-chip chip-bottom"><span className="chip-icon chip-icon-teal"><Waves size={16} /></span><span><b>Live mindfully</b><small>Leave a lighter footprint</small></span></div>
              <span className="art-sprout"><Leaf size={36} /></span>
            </div>
            <span className="art-caption"><span /> A brighter, greener SCET</span>
          </motion.div>
        </div>
        <div className="hero-bottom container">
          <span>OUR SHARED COMMITMENT</span>
          <span className="bottom-line" />
          <span>HEALTH · HYGIENE · COMMUNITY</span>
        </div>
      </section>

      <section className="approach-section section-pad" id="features">
        <div className="container">
          <div className="section-heading">
            <span className="section-kicker">A thoughtful beginning</span>
            <h2>Small daily care.<br /><span>Lasting campus change.</span></h2>
            <p>Wellbeing is built into the spaces we share. i-Swachh brings that belief to life with a campus-first approach.</p>
          </div>
          <div className="principle-grid">
            {principles.map((principle, index) => (
              <motion.article
                className="principle-card"
                key={principle.title}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.45, delay: index * 0.1 }}
              >
                <span className="principle-icon"><principle.icon size={21} /></span>
                <span className="principle-index">0{index + 1}</span>
                <h3>{principle.title}</h3>
                <p>{principle.text}</p>
                <span className="principle-arrow"><ArrowUpRight size={17} /></span>
              </motion.article>
            ))}
          </div>
        </div>
      </section>

      <section className="impact-section" id="impact">
        <div className="container impact-grid">
          <div className="impact-visual">
            <div className="impact-circle circle-outer" />
            <div className="impact-circle circle-middle" />
            <div className="impact-circle circle-inner"><Leaf size={46} /></div>
            <span className="impact-petal petal-a"><Check size={18} /></span>
            <span className="impact-petal petal-b"><Waves size={18} /></span>
            <span className="impact-petal petal-c"><HeartHandshake size={18} /></span>
          </div>
          <div className="impact-copy">
            <span className="section-kicker">Designed for our campus</span>
            <h2>A little more care<br />goes a <span>long way.</span></h2>
            <p>Because a welcoming campus isn't just where we learn — it's a place we look after, together. This foundation is the first step towards making that shared vision visible.</p>
            <Button variant="outline" onClick={onExplore}>Preview the experience <ArrowRight size={16} /></Button>
          </div>
        </div>
      </section>

      <footer className="site-footer">
        <div className="container footer-inner">
          <Brand inverse />
          <span>Made for a cleaner, kinder campus.</span>
          <button type="button" className="footer-top" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>Back to top ↑</button>
        </div>
      </footer>
    </main>
  )
}
