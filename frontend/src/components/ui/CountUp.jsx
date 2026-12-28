import { useEffect, useState } from 'react'

export default function CountUp({ value, suffix = '', duration = 600 }) {
  const numeric = typeof value === 'number' && Number.isFinite(value) ? value : null
  const [display, setDisplay] = useState(numeric ?? 0)

  useEffect(() => {
    if (numeric === null) return undefined
    const reduced = typeof window !== 'undefined'
      && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduced || duration <= 0) {
      setDisplay(numeric)
      return undefined
    }

    let frameId = 0
    const start = performance.now()
    const tick = (now) => {
      const progress = Math.min(1, (now - start) / duration)
      const eased = 1 - ((1 - progress) ** 3)
      setDisplay(Math.round(numeric * eased))
      if (progress < 1) frameId = requestAnimationFrame(tick)
    }
    frameId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frameId)
  }, [numeric, duration])

  if (numeric === null) return <span>—</span>
  return <span>{display}{suffix}</span>
}
