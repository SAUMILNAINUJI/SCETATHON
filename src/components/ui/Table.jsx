import React from 'react';
import { EmptyState } from './EmptyState';

export function Table({ columns, data, loading = false, emptyTitle = 'No records found', emptyDescription, renderMobileCard }) {
  if (loading) {
    return (
      <div className="space-y-3">
        {[1, 2, 3].map((n) => (
          <div key={n} className="h-14 rounded-2xl bg-slate-200/70 animate-pulse" />
        ))}
      </div>
    );
  }

  if (!data || data.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <>
      {/* Desktop Table */}
      <div className="hidden md:block bg-white rounded-[16px] border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80">
                {columns.map((col) => (
                  <th
                    key={col.key}
                    className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500"
                  >
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.map((row, idx) => (
                <tr key={row.id || idx} className="hover:bg-slate-50/60 transition-colors">
                  {columns.map((col) => (
                    <td key={col.key} className="px-4 py-3.5 text-sm text-[#0F172A]">
                      {col.render ? col.render(row) : row[col.key]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Cards */}
      <div className="md:hidden space-y-3">
        {data.map((row, idx) =>
          renderMobileCard ? (
            <React.Fragment key={row.id || idx}>{renderMobileCard(row)}</React.Fragment>
          ) : (
            <div
              key={row.id || idx}
              className="bg-white rounded-[16px] border border-slate-200/80 p-4 shadow-sm space-y-2"
            >
              {columns.map((col) => (
                <div key={col.key} className="flex items-start justify-between gap-3 text-sm">
                  <span className="text-slate-500 font-medium shrink-0">{col.label}</span>
                  <span className="text-right text-[#0F172A]">
                    {col.render ? col.render(row) : row[col.key]}
                  </span>
                </div>
              ))}
            </div>
          )
        )}
      </div>
    </>
  );
}
