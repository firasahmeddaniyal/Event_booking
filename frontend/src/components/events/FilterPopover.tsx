import { SlidersHorizontal } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { formatCents } from '../../utils/format';
import { Button } from '../ui/Button';

export interface AdvancedFilters {
  dateFrom: string;
  dateTo: string;
  priceMaxCents: number;
}

interface FilterPopoverProps {
  filters: AdvancedFilters;
  maxPriceCapCents: number;
  onApply: (next: AdvancedFilters) => void;
  onReset: () => void;
}

export function FilterPopover({ filters, maxPriceCapCents, onApply, onReset }: FilterPopoverProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<AdvancedFilters>(filters);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDraft(filters);
  }, [filters]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const activeCount =
    (filters.dateFrom ? 1 : 0) +
    (filters.dateTo ? 1 : 0) +
    (filters.priceMaxCents < maxPriceCapCents ? 1 : 0);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition ${
          activeCount > 0
            ? 'border-accent bg-accent-soft text-accent'
            : 'border-border bg-surface text-ink-secondary hover:text-ink'
        }`}
      >
        <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
        <span>Filters</span>
        {activeCount > 0 && (
          <span className="flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-accent px-1.5 text-[11px] font-semibold text-white">
            {activeCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Filter events by date and price"
          className="glass-surface absolute left-0 z-30 mt-2 w-[min(20rem,calc(100vw-2rem))] rounded-card border border-border bg-surface p-5 shadow-sheet sm:left-auto sm:right-0"
        >
          <div className="space-y-4">
            <div>
              <label
                htmlFor="filter-date-from"
                className="block text-xs font-medium text-ink-secondary"
              >
                From date
              </label>
              <input
                id="filter-date-from"
                type="date"
                value={draft.dateFrom}
                onChange={(e) => setDraft((prev) => ({ ...prev, dateFrom: e.target.value }))}
                className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-ink"
              />
            </div>

            <div>
              <label
                htmlFor="filter-date-to"
                className="block text-xs font-medium text-ink-secondary"
              >
                To date
              </label>
              <input
                id="filter-date-to"
                type="date"
                value={draft.dateTo}
                onChange={(e) => setDraft((prev) => ({ ...prev, dateTo: e.target.value }))}
                className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-ink"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="filter-price-max" className="font-medium text-ink-secondary">
                  Max ticket price
                </label>
                <span className="font-semibold tabular-nums text-ink">
                  {draft.priceMaxCents >= maxPriceCapCents
                    ? 'Any price'
                    : formatCents(draft.priceMaxCents)}
                </span>
              </div>
              <input
                id="filter-price-max"
                type="range"
                min={1000}
                max={maxPriceCapCents}
                step={500}
                value={draft.priceMaxCents}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, priceMaxCents: Number(e.target.value) }))
                }
                className="mt-2 w-full accent-[var(--color-accent)]"
              />
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  onReset();
                  setOpen(false);
                }}
              >
                Reset
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  onApply(draft);
                  setOpen(false);
                }}
              >
                Apply Filters
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
