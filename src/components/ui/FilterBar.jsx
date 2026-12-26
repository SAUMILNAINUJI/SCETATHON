import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './Button';

export function FilterBar({
  filters = [],
  totalCount = 0,
  page = 1,
  pageSize = 10,
  onPageChange,
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [mobileOpen, setMobileOpen] = useState(false);

  const search = searchParams.get('search') || '';
  const sort = searchParams.get('sort') || 'newest';

  const setParam = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === 'All') next.delete(key);
    else next.set(key, value);
    next.set('page', '1');
    setSearchParams(next);
  };

  const clearAll = () => {
    setSearchParams({});
  };

  const activeChips = [];
  if (search) activeChips.push({ key: 'search', label: `Search: ${search}` });
  filters.forEach((f) => {
    const val = searchParams.get(f.key);
    if (val && val !== 'All') activeChips.push({ key: f.key, label: `${f.label}: ${val}` });
  });

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  const renderSelects = () => (
    <>
      {filters.map((f) => (
        <select
          key={f.key}
          value={searchParams.get(f.key) || 'All'}
          onChange={(e) => setParam(f.key, e.target.value)}
          className="min-h-[40px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
        >
          <option value="All">All {f.label}</option>
          {f.options.map((opt) => (
            <option key={opt} value={opt}>{opt}</option>
          ))}
        </select>
      ))}
      <select
        value={sort}
        onChange={(e) => setParam('sort', e.target.value)}
        className="min-h-[40px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
      >
        <option value="newest">Sort: Newest</option>
        <option value="oldest">Sort: Oldest</option>
        <option value="name">Sort: Name</option>
      </select>
    </>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setParam('search', e.target.value)}
            placeholder="Search..."
            className="w-full min-h-[40px] pl-10 pr-4 rounded-xl border border-slate-300 bg-white text-sm"
          />
        </div>

        {/* Desktop Filters */}
        <div className="hidden md:flex flex-wrap items-center gap-2">{renderSelects()}</div>

        {/* Mobile Filter Trigger */}
        <Button
          variant="secondary"
          size="sm"
          className="md:hidden"
          onClick={() => setMobileOpen(true)}
        >
          <SlidersHorizontal className="w-4 h-4" /> Filters
          {activeChips.length > 0 && ` (${activeChips.length})`}
        </Button>
      </div>

      {/* Active Filter Chips + Result Count */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-medium text-slate-700">{totalCount} results</span>
          {activeChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => setParam(chip.key, '')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-[#059669] border border-emerald-200 font-medium cursor-pointer"
            >
              {chip.label} <X className="w-3 h-3" />
            </button>
          ))}
          {activeChips.length > 0 && (
            <button
              type="button"
              onClick={clearAll}
              className="text-[#E11D48] font-semibold hover:underline ml-1 cursor-pointer"
            >
              Clear all
            </button>
          )}
        </div>

        {onPageChange && totalPages > 1 && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
              className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-40 cursor-pointer"
              aria-label="Previous page"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2 font-medium">
              {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => onPageChange(page + 1)}
              className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-40 cursor-pointer"
              aria-label="Next page"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Mobile Bottom Sheet */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-end md:hidden">
          <div className="w-full bg-white rounded-t-3xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">Filters &amp; Sort</h3>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="p-2 rounded-xl hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3">{renderSelects()}</div>
            <div className="flex gap-2 pt-2">
              <Button variant="secondary" className="flex-1" onClick={clearAll}>Clear all</Button>
              <Button className="flex-1" onClick={() => setMobileOpen(false)}>Apply</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
