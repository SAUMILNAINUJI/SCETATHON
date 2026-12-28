export default function Badge({ children, tone = 'neutral', dot = false, icon: Icon = null, className = '' }) {
  return (
    <span className={`badge badge-${tone} ${className}`.trim()}>
      {Icon ? <Icon size={13} aria-hidden="true" /> : dot ? <span className="badge-dot" aria-hidden="true" /> : null}
      {children}
    </span>
  )
}
