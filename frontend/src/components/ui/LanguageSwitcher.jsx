import { useTranslation } from 'react-i18next'
import { applyLanguage } from '../../i18n.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { api } from '../../lib/api.js'

const OPTIONS = [
  { code: 'en', label: 'English' },
  { code: 'gu', label: 'ગુજરાતી' },
  { code: 'hi', label: 'हिन्दी' },
]

export default function LanguageSwitcher({ compact = false, className = '' }) {
  const { i18n, t } = useTranslation()
  const { user, updateUser } = useAuth()
  const active = i18n.language?.slice(0, 2) || 'en'

  async function selectLanguage(code) {
    applyLanguage(code)
    if (user && user.preferredLanguage !== code) {
      try {
        const { data } = await api.patch('/auth/profile', { preferredLanguage: code })
        if (data?.user) updateUser(data.user)
      } catch {
        // Local preference is already saved; ignore transient sync errors
      }
    }
  }

  return (
    <div
      className={`lang-switcher ${compact ? 'lang-switcher-compact' : ''} ${className}`.trim()}
      role="group"
      aria-label={t('common.language')}
    >
      {OPTIONS.map((option, index) => (
        <span key={option.code} className="lang-switcher-item">
          {index > 0 && <span className="lang-switcher-sep" aria-hidden="true">|</span>}
          <button
            type="button"
            className={`lang-switcher-btn ${active === option.code ? 'lang-switcher-btn-active' : ''}`}
            aria-pressed={active === option.code}
            onClick={() => selectLanguage(option.code)}
          >
            {option.label}
          </button>
        </span>
      ))}
    </div>
  )
}
