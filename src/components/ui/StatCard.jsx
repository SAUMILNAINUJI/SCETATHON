import React from 'react';
import { Card } from './Card';

const TONES = {
  emerald: 'bg-emerald-50 text-[#047857]',
  success: 'bg-green-50 text-[#16A34A]',
  warning: 'bg-amber-50 text-[#D97706]',
  danger: 'bg-red-50 text-[#DC2626]',
  slate: 'bg-slate-100 text-slate-700',
};

export function StatCard({ label, value, subtext, icon: Icon, tone = 'emerald' }) {
  return (
    <Card className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <p className="text-sm font-medium text-slate-500 truncate">{label}</p>
        <p className="mt-1 text-2xl font-bold text-[#0F172A] font-[Poppins]">{value}</p>
        {subtext && <p className="mt-1 text-xs text-slate-500">{subtext}</p>}
      </div>
      {Icon && (
        <div className={`p-3 rounded-xl shrink-0 ${TONES[tone] || TONES.emerald}`}>
          <Icon className="w-5 h-5" />
        </div>
      )}
    </Card>
  );
}
