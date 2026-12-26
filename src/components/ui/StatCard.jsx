import React from 'react';
import { Card } from './Card';

const TONES = {
  emerald: 'bg-emerald-50 text-[#059669]',
  success: 'bg-emerald-50 text-[#059669]',
  indigo: 'bg-indigo-50 text-[#4F46E5]',
  warning: 'bg-amber-50 text-[#F59E0B]',
  amber: 'bg-amber-50 text-[#F59E0B]',
  danger: 'bg-rose-50 text-[#E11D48]',
  rose: 'bg-rose-50 text-[#E11D48]',
  sky: 'bg-sky-50 text-[#0284C7]',
  slate: 'bg-slate-100 text-slate-700',
};

export function StatCard({ label, value, subtext, icon: Icon, tone = 'emerald' }) {
  return (
    <Card className="flex items-start justify-between gap-4 hover:shadow-md transition-shadow">
      <div className="min-w-0">
        <p className="text-sm font-medium text-slate-500 truncate">{label}</p>
        <p className="mt-1 text-2xl font-bold text-[#0F172A] font-[Poppins]">{value}</p>
        {subtext && <p className="mt-1 text-xs text-slate-500">{subtext}</p>}
      </div>
      {Icon && (
        <div className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 ${TONES[tone] || TONES.emerald}`}>
          <Icon className="w-5 h-5" />
        </div>
      )}
    </Card>
  );
}
