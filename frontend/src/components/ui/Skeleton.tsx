export function EventCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="overflow-hidden rounded-card border border-border bg-surface shadow-card"
    >
      <div className="h-44 w-full animate-pulse bg-surface-subtle" />
      <div className="space-y-3 p-5">
        <div className="h-3 w-24 animate-pulse rounded-full bg-surface-subtle" />
        <div className="h-6 w-3/4 animate-pulse rounded-lg bg-surface-subtle" />
        <div className="h-4 w-2/3 animate-pulse rounded-lg bg-surface-subtle" />
        <div className="flex items-center justify-between pt-3">
          <div className="h-6 w-16 animate-pulse rounded-lg bg-surface-subtle" />
          <div className="h-7 w-24 animate-pulse rounded-full bg-surface-subtle" />
        </div>
      </div>
    </div>
  );
}

export function TicketCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="overflow-hidden rounded-card border border-border bg-surface p-6 shadow-card"
    >
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2.5">
          <div className="h-3 w-20 animate-pulse rounded-full bg-surface-subtle" />
          <div className="h-6 w-56 animate-pulse rounded-lg bg-surface-subtle" />
          <div className="h-4 w-40 animate-pulse rounded-lg bg-surface-subtle" />
        </div>
        <div className="h-8 w-24 animate-pulse rounded-full bg-surface-subtle" />
      </div>
    </div>
  );
}
