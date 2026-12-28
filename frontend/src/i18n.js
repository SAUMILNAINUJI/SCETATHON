import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from './locales/en.json'
import gu from './locales/gu.json'
import hi from './locales/hi.json'

export const SUPPORTED_LANGS = ['en', 'gu', 'hi']

export const INTL_LOCALES = {
  en: 'en-IN',
  gu: 'gu-IN',
  hi: 'hi-IN',
}

export const SPEECH_LOCALES = {
  en: 'en-IN',
  gu: 'gu-IN',
  hi: 'hi-IN',
}

export function getSavedLanguage() {
  if (typeof window === 'undefined') return 'en'
  const saved = window.localStorage?.getItem('iswachh-lang')
  return SUPPORTED_LANGS.includes(saved) ? saved : 'en'
}

export function getIntlLocale(lang = i18n.language) {
  return INTL_LOCALES[lang] || 'en-IN'
}

export function formatLocaleDate(value, options = {}) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(getIntlLocale(), options).format(date)
}

export function formatLocaleNumber(value, options = {}) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
  return new Intl.NumberFormat(getIntlLocale(), options).format(value)
}

export function applyLanguage(lang) {
  const next = SUPPORTED_LANGS.includes(lang) ? lang : 'en'
  i18n.changeLanguage(next)
  if (typeof window !== 'undefined') {
    try {
      window.localStorage?.setItem('iswachh-lang', next)
    } catch {
      // Ignore storage errors
    }
    document.documentElement.lang = next
    window.dispatchEvent(new CustomEvent('iswachh-lang-change', { detail: next }))
  }
  return next
}

const initialLanguage = getSavedLanguage()
if (typeof document !== 'undefined') {
  document.documentElement.lang = initialLanguage
}

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    gu: { translation: gu },
    hi: { translation: hi },
  },
  lng: initialLanguage,
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
})

export default i18n
