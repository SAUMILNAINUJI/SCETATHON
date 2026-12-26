import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Button } from './Button';

export function ErrorState({ message = 'Something went wrong while loading data.', onRetry }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-10 px-4 bg-red-50/60 rounded-[16px] border border-red-200">
      <div className="w-11 h-11 rounded-2xl bg-red-100 text-[#DC2626] flex items-center justify-center mb-3">
        <AlertTriangle className="w-5 h-5" />
      </div>
      <h3 className="text-base font-semibold text-[#0F172A]">Unable to load</h3>
      <p className="mt-1 text-sm text-slate-600 max-w-sm">{message}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry} className="mt-4">
          <RotateCcw className="w-4 h-4" /> Retry
        </Button>
      )}
    </div>
  );
}
