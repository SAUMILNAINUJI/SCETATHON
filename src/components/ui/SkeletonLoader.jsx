import React from 'react';

export function SkeletonLoader({ rows = 3 }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-16 rounded-[16px] bg-slate-200/70 animate-pulse" />
      ))}
    </div>
  );
}
