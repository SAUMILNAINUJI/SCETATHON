import React from 'react';

export function Card({ children, className = '', padding = 'p-5', ...props }) {
  return (
    <div
      className={`bg-white rounded-[16px] border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.06),0_1px_2px_-1px_rgba(15,23,42,0.04)] ${padding} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
