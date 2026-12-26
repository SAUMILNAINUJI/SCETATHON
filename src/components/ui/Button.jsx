import React from 'react';

const VARIANTS = {
  primary: 'bg-[#059669] hover:bg-[#064E3B] text-white shadow-sm',
  secondary: 'bg-white hover:bg-slate-50 text-[#0F172A] border border-slate-200',
  danger: 'bg-[#E11D48] hover:bg-rose-700 text-white shadow-sm',
  ghost: 'bg-transparent hover:bg-slate-100 text-[#0F172A]',
  outline: 'bg-transparent border border-[#059669] text-[#059669] hover:bg-emerald-50',
};

const SIZES = {
  sm: 'min-h-[40px] px-3 text-sm',
  md: 'min-h-[44px] px-4 text-sm',
  lg: 'min-h-[48px] px-6 text-base',
};

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  disabled = false,
  type = 'button',
  onClick,
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-[#047857]/40 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${VARIANTS[variant] || VARIANTS.primary} ${SIZES[size] || SIZES.md} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
