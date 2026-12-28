export function Skeleton({ className = '', height = 16, width = '100%' }) {
  return (
    <span
      className={`skeleton-block ${className}`.trim()}
      style={{ height: typeof height === 'number' ? `${height}px` : height, width }}
      aria-hidden="true"
    />
  )
}

export function SkeletonCard({ lines = 3 }) {
  return (
    <div className="skeleton-card" role="status" aria-label="Loading content">
      <Skeleton width="40%" height={14} />
      {Array.from({ length: lines }, (_, index) => (
        <Skeleton key={index} width={index === lines - 1 ? '65%' : '100%'} height={14} />
      ))}
    </div>
  )
}
