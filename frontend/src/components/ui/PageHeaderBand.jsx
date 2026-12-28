export default function PageHeaderBand({ kicker, title, description, action, className = '' }) {
  return (
    <section className={`page-header-band ${className}`.trim()}>
      <div className="page-header-band-circles" aria-hidden="true">
        <span className="phb-circle phb-circle-one" />
        <span className="phb-circle phb-circle-two" />
        <span className="phb-circle phb-circle-three" />
      </div>
      <div className="page-header-band-content">
        {kicker && <span className="page-header-band-kicker">{kicker}</span>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action && <div className="page-header-band-action">{action}</div>}
    </section>
  )
}
