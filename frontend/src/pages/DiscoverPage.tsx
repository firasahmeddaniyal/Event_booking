import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { CalendarX2, ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiClient } from '../api/client';
import { BookingSheet } from '../components/events/BookingSheet';
import { EventCard } from '../components/events/EventCard';
import { FilterPopover, type AdvancedFilters } from '../components/events/FilterPopover';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { EventCardSkeleton } from '../components/ui/Skeleton';
import type { EventCategory, EventDto } from '../types/api';

type CategoryFilter = 'all' | EventCategory;

const MAX_PRICE_CAP_CENTS = 50_000;
const PAGE_LIMIT = 9;

const INITIAL_FILTERS: AdvancedFilters = {
  dateFrom: '',
  dateTo: '',
  priceMaxCents: MAX_PRICE_CAP_CENTS,
};

export function DiscoverPage() {
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [filters, setFilters] = useState<AdvancedFilters>(INITIAL_FILTERS);
  const [page, setPage] = useState(1);
  const [selectedEvent, setSelectedEvent] = useState<EventDto | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
      setPage(1);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const hasSearchFilters =
    Boolean(debouncedQuery) ||
    category !== 'all' ||
    Boolean(filters.dateFrom) ||
    Boolean(filters.dateTo) ||
    filters.priceMaxCents < MAX_PRICE_CAP_CENTS;

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['events', { debouncedQuery, category, filters, page }],
    queryFn: () => {
      if (!hasSearchFilters) {
        return apiClient.listEvents({ page, limit: PAGE_LIMIT });
      }
      return apiClient.searchEvents({
        q: debouncedQuery || undefined,
        category: category === 'all' ? undefined : category,
        dateFrom: filters.dateFrom || undefined,
        dateTo: filters.dateTo || undefined,
        priceMax: filters.priceMaxCents < MAX_PRICE_CAP_CENTS ? filters.priceMaxCents : undefined,
        page,
        limit: PAGE_LIMIT,
      });
    },
    placeholderData: keepPreviousData,
  });

  const resetAll = () => {
    setSearchInput('');
    setDebouncedQuery('');
    setCategory('all');
    setFilters(INITIAL_FILTERS);
    setPage(1);
  };

  const events = data?.events ?? [];
  const meta = data?.meta;

  return (
    <div className="space-y-8">
      <section className="space-y-3 pt-2">
        <p className="text-xs font-semibold uppercase tracking-widest text-accent">
          Live Experiences
        </p>
        <h1 className="max-w-2xl text-3xl font-semibold tracking-tight text-ink sm:text-5xl sm:leading-[1.08]">
          Unforgettable moments, one tap away.
        </h1>
        <p className="max-w-xl text-base text-ink-secondary">
          Explore upcoming concerts, design conferences, championship games, and stage premieres.
        </p>
      </section>

      <section aria-label="Search and filters" className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-tertiary"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search events by name or venue"
              placeholder="Search concerts, venues, cities..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full rounded-full border border-border bg-surface py-2.5 pl-11 pr-10 text-sm text-ink shadow-sm placeholder:text-ink-tertiary"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-ink-tertiary hover:bg-surface-subtle hover:text-ink"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <FilterPopover
            filters={filters}
            maxPriceCapCents={MAX_PRICE_CAP_CENTS}
            onApply={(next) => {
              setFilters(next);
              setPage(1);
            }}
            onReset={() => {
              setFilters(INITIAL_FILTERS);
              setPage(1);
            }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <SegmentedControl
            ariaLabel="Filter events by category"
            layoutGroupId="discover-category"
            value={category}
            onChange={(next) => {
              setCategory(next);
              setPage(1);
            }}
            options={[
              { value: 'all', label: 'All' },
              { value: 'concert', label: 'Concerts' },
              { value: 'conference', label: 'Conference' },
              { value: 'sports', label: 'Sports' },
              { value: 'theatre', label: 'Theatre' },
            ]}
          />

          {meta && !isLoading && (
            <p className="text-xs font-medium text-ink-secondary tabular-nums">
              {meta.total} {meta.total === 1 ? 'upcoming event' : 'upcoming events'}
            </p>
          )}
        </div>
      </section>

      {isError ? (
        <EmptyState
          icon={CalendarX2}
          title="Could not load events"
          description={error instanceof Error ? error.message : 'Please try refreshing.'}
          action={<Button onClick={() => void refetch()}>Try Again</Button>}
        />
      ) : isLoading ? (
        <div
          aria-label="Loading events"
          className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3"
        >
          {Array.from({ length: 6 }, (_, idx) => (
            <EventCardSkeleton key={idx} />
          ))}
        </div>
      ) : events.length === 0 ? (
        <EmptyState
          icon={CalendarX2}
          title="No matching events"
          description="Try broadening your search keywords, date range, or price filter."
          action={
            hasSearchFilters ? (
              <Button variant="secondary" onClick={resetAll}>
                Clear Filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <section
            aria-label="Upcoming events"
            className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3"
          >
            {events.map((event, idx) => (
              <EventCard
                key={event.id}
                event={event}
                index={idx}
                onSelect={(ev) => setSelectedEvent(ev)}
              />
            ))}
          </section>

          {meta && meta.totalPages > 1 && (
            <nav
              aria-label="Event pagination"
              className="flex items-center justify-center gap-3 pt-4"
            >
              <Button
                variant="secondary"
                size="sm"
                disabled={meta.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                Previous
              </Button>
              <span className="text-xs font-medium tabular-nums text-ink-secondary">
                Page {meta.page} of {meta.totalPages}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={meta.page >= meta.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </nav>
          )}
        </>
      )}

      <BookingSheet event={selectedEvent} onClose={() => setSelectedEvent(null)} />
    </div>
  );
}
