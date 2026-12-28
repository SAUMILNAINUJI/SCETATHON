import { useEffect, useRef, useState } from 'react'
import { Check, Mic, RotateCcw, Square, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import Button from './Button.jsx'

const SPEECH_LANGUAGES = [
  { code: 'en-IN', label: 'English' },
  { code: 'gu-IN', label: 'ગુજરાતી' },
  { code: 'hi-IN', label: 'हिन्दी' },
]

function detectDefaultLanguage() {
  const stored = typeof window !== 'undefined' ? window.localStorage?.getItem('iswachh-lang') : ''
  const docLang = typeof document !== 'undefined' ? document.documentElement.lang : ''
  const navLang = typeof navigator !== 'undefined' ? navigator.language : ''
  const candidate = (stored || docLang || navLang || 'en-IN').toLowerCase()
  if (candidate.startsWith('gu')) return 'gu-IN'
  if (candidate.startsWith('hi')) return 'hi-IN'
  return 'en-IN'
}

function getSpeechRecognition() {
  if (typeof window === 'undefined') return null
  return window.SpeechRecognition || window.webkitSpeechRecognition || null
}

function getFriendlyErrorMessage(code) {
  if (code === 'not-allowed' || code === 'service-not-allowed') {
    return 'Microphone permission was denied. Allow microphone access in your browser settings, or type your message.'
  }
  if (code === 'no-speech') {
    return 'Nothing was heard. Try speaking closer to the microphone, or type your message.'
  }
  if (code === 'network') {
    return 'Voice typing needs an internet connection. Check your connection, or type your message.'
  }
  if (code === 'audio-capture') {
    return 'No microphone was found on this device. You can type your message instead.'
  }
  return 'Could not complete voice typing. Please try again or type your message.'
}

export default function VoiceInput({ onInsert, disabled = false }) {
  const { t, i18n } = useTranslation()
  const [supported] = useState(() => Boolean(getSpeechRecognition()))
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine))
  const [language, setLanguage] = useState(detectDefaultLanguage)
  const [phase, setPhase] = useState('idle') // idle | listening | review
  const [liveText, setLiveText] = useState('')
  const [draftText, setDraftText] = useState('')
  const [error, setError] = useState('')
  const recognitionRef = useRef(null)
  const finalTranscriptRef = useRef('')
  const errorOccurredRef = useRef(false)

  useEffect(() => {
    if (phase === 'idle') {
      const code = (i18n.language || 'en').slice(0, 2)
      setLanguage(code === 'gu' ? 'gu-IN' : code === 'hi' ? 'hi-IN' : 'en-IN')
    }
  }, [i18n.language, phase])

  useEffect(() => {
    const onOnline = () => setOnline(true)
    const onOffline = () => setOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  useEffect(() => () => {
    try {
      recognitionRef.current?.abort()
    } catch {
      // Ignore abort errors during unmount
    }
  }, [])

  function startListening() {
    const SpeechRecognition = getSpeechRecognition()
    if (!SpeechRecognition) {
      setError('Voice typing is not supported in this browser. You can type your message instead.')
      return
    }

    setError('')
    setLiveText('')
    setDraftText('')
    finalTranscriptRef.current = ''
    errorOccurredRef.current = false

    try {
      const recognition = new SpeechRecognition()
      recognition.lang = language
      recognition.interimResults = true
      recognition.continuous = true
      recognition.maxAlternatives = 1

      recognition.onresult = (event) => {
        let finalChunk = ''
        let interimChunk = ''
        for (let i = 0; i < event.results.length; i += 1) {
          const transcript = event.results[i][0]?.transcript || ''
          if (event.results[i].isFinal) {
            finalChunk += `${transcript} `
          } else {
            interimChunk += transcript
          }
        }
        finalTranscriptRef.current = finalChunk.trim()
        setLiveText(`${finalChunk}${interimChunk}`.trim())
      }

      recognition.onerror = (event) => {
        errorOccurredRef.current = true
        setError(getFriendlyErrorMessage(event?.error))
        setPhase('idle')
        recognitionRef.current = null
      }

      recognition.onend = () => {
        recognitionRef.current = null
        if (errorOccurredRef.current) return
        const captured = (finalTranscriptRef.current || '').trim()
        if (!captured) {
          setPhase((current) => {
            if (current === 'listening') {
              setError(getFriendlyErrorMessage('no-speech'))
            }
            return 'idle'
          })
          return
        }
        setDraftText(captured)
        setPhase('review')
      }

      recognitionRef.current = recognition
      setPhase('listening')
      recognition.start()
    } catch {
      setError('Could not start voice typing. Please try again or type your message.')
      setPhase('idle')
    }
  }

  function stopListening() {
    const recognition = recognitionRef.current
    if (!recognition) return
    try {
      recognition.stop()
    } catch {
      setPhase('idle')
    }
  }

  function confirmInsert() {
    const text = draftText.trim()
    if (!text) return
    onInsert(text)
    setDraftText('')
    setLiveText('')
    setError('')
    setPhase('idle')
  }

  function cancelReview() {
    setDraftText('')
    setLiveText('')
    setError('')
    setPhase('idle')
  }

  return (
    <div className="voice-input-shell">
      <div className="voice-input-controls">
        <label className="voice-lang-label">
          <span className="sr-only">{t('voice.languageLabel')}</span>
          <select
            className="voice-lang-select"
            value={language}
            onChange={(event) => setLanguage(event.target.value)}
            disabled={disabled || phase === 'listening'}
            aria-label={t('voice.languageLabel')}
          >
            {SPEECH_LANGUAGES.map((item) => (
              <option key={item.code} value={item.code}>{item.label}</option>
            ))}
          </select>
        </label>

        {phase === 'listening' ? (
          <Button
            type="button"
            variant="danger"
            size="sm"
            onClick={stopListening}
            className="voice-mic-btn voice-mic-btn-listening"
          >
            <Square size={13} /> {t('voice.stop')}
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={startListening}
            disabled={disabled || !supported || !online}
            className="voice-mic-btn"
            aria-label={t('voice.speak')}
          >
            <Mic size={14} /> {t('voice.speak')}
          </Button>
        )}
      </div>

      {!online && (
        <p className="voice-input-note" role="status">
          {t('voice.noInternet')}
        </p>
      )}

      {!supported && (
        <p className="voice-input-note" role="status">
          Voice typing is not supported in this browser. You can type your message instead.
        </p>
      )}

      {error && (
        <p className="voice-input-error" role="alert">{error}</p>
      )}

      {phase === 'listening' && (
        <div className="voice-listening-box" role="status" aria-live="polite">
          <span className="voice-pulse-dot" aria-hidden="true" />
          <div className="voice-listening-content">
            <strong>{t('voice.listening')}</strong>
            <p>{liveText || t('voice.speakNow')}</p>
          </div>
        </div>
      )}

      {phase === 'review' && (
        <div className="voice-review-box" role="region" aria-label={t('voice.reviewPrompt')}>
          <label className="voice-review-label">
            <span>{t('voice.reviewPrompt')}</span>
            <textarea
              className="input voice-review-textarea"
              rows={3}
              value={draftText}
              onChange={(event) => setDraftText(event.target.value)}
            />
          </label>
          <div className="voice-review-actions">
            <Button type="button" size="sm" onClick={confirmInsert} disabled={!draftText.trim()}>
              <Check size={14} /> {t('voice.useText')}
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={startListening}>
              <RotateCcw size={14} /> {t('voice.recordAgain')}
            </Button>
            <Button type="button" variant="quiet" size="sm" onClick={cancelReview}>
              <X size={14} /> {t('common.cancel')}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
