import { Calendar, MapPin, Ticket } from 'lucide-react';
import type { BookingDto } from '../../types/api';
import {
  CATEGORY_LABELS,
  formatBookedDate,
  formatCents,
  formatEventDateTime,
} from '../../utils/format';
import { Button } from '../ui/Button';
import { CategoryArtwork } from '../ui/CategoryArtwork';

interface WalletTicketCardProps {
  booking: BookingDto;
  nowMs?: number;
  onRequestCancel: (booking: BookingDto) => void;
}

export function WalletTicketCard({ booking, nowMs, onRequestCancel }: WalletTicketCardProps) {
  const currentMs = nowMs ?? Date.now();
  const isUpcoming = new Date(booking.event.startsAt).getTime() > currentMs;
  const canCancel = booking.status === 'confirmed' && isUpcoming;

  const statusConfig =
    booking.status === 'cancelled'
      ? { label: 'Cancelled', classes: 'bg-danger/15 text-danger' }
      : isUpcoming
        ? { label: 'Confirmed', classes: 'bg-success/15 text-success' }
        : { label: 'Past Event', classes: 'bg-surface-subtle text-ink-secondary' };

  return (
    <article
      data-testid={`ticket-card-${booking.id}`}
      className="overflow-hidden rounded-card border border-border bg-surface shadow-card"
    >
      <CategoryArtwork
        category={booking.event.category}
        code={booking.event.code}
        heightClass="h-24"
      >
        <div className="flex h-full items-start justify-between p-4">
          <span className="rounded-full bg-black/35 px-3 py-1 text-[11px] font-medium text-white backdrop-blur-md">
            {CATEGORY_LABELS[booking.event.category] ?? booking.event.category}
          </span>
          <span
            className={`rounded-full bg-white/90 px-3 py-1 text-xs font-semibold backdrop-blur-md dark:bg-black/75 ${
              booking.status === 'cancelled'
                ? 'text-danger'
                : isUpcoming
                  ? 'text-success'
                  : 'text-ink-secondary'
            }`}
          >
            {statusConfig.label}
          </span>
        </div>
      </CategoryArtwork>

      <div className="p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div>
            <h3 className="text-lg font-semibold tracking-tight text-ink">{booking.event.name}</h3>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-secondary">
              <MapPin className="h-3.5 w-3.5 text-ink-tertiary" aria-hidden="true" />
              <span>{booking.event.venue}</span>
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-secondary">
              <Calendar className="h-3.5 w-3.5 text-ink-tertiary" aria-hidden="true" />
              <span>{formatEventDateTime(booking.event.startsAt)}</span>
            </p>
          </div>

          <div className="text-left sm:text-right">
            <p className="text-xs font-medium text-ink-tertiary">Total Paid</p>
            <p className="text-xl font-semibold tracking-tight tabular-nums text-ink">
              {formatCents(booking.totalPriceCents)}
            </p>
          </div>
        </div>

        {/* Wallet-style perforated divider */}
        <div className="relative my-5 flex items-center" aria-hidden="true">
          <span className="absolute -left-8 h-5 w-5 rounded-full border border-border bg-canvas" />
          <div className="w-full border-t border-dashed border-border" />
          <span className="absolute -right-8 h-5 w-5 rounded-full border border-border bg-canvas" />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-xs text-ink-secondary">
            <span className="inline-flex items-center gap-1.5 font-medium text-ink">
              <Ticket className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              {booking.tickets} {booking.tickets === 1 ? 'Ticket' : 'Tickets'}
            </span>
            <span aria-hidden="true">•</span>
            <span>Booked {formatBookedDate(booking.bookedAt)}</span>
            {booking.cancelledAt && (
              <>
                <span aria-hidden="true">•</span>
                <span>Cancelled {formatBookedDate(booking.cancelledAt)}</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${statusConfig.classes}`}
            >
              {statusConfig.label}
            </span>
            {canCancel && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onRequestCancel(booking)}
                aria-label={`Cancel booking for ${booking.event.name}`}
              >
                Cancel
              </Button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
