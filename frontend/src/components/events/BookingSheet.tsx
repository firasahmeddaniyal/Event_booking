import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Calendar, MapPin, Ticket } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ApiError, apiClient } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import type { EventDto } from '../../types/api';
import { CATEGORY_LABELS, formatCents, formatEventDateTime } from '../../utils/format';
import { Button } from '../ui/Button';
import { CategoryArtwork } from '../ui/CategoryArtwork';
import { Sheet } from '../ui/Sheet';
import { Stepper } from '../ui/Stepper';

interface BookingSheetProps {
  event: EventDto | null;
  onClose: () => void;
  nowMs?: number;
}

export function BookingSheet({ event, onClose, nowMs }: BookingSheetProps) {
  const [tickets, setTickets] = useState(1);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  useEffect(() => {
    setTickets(1);
    setErrorMessage(null);
  }, [event?.id]);

  const mutation = useMutation({
    mutationFn: ({ eventId, count }: { eventId: string; count: number }) =>
      apiClient.bookEvent(eventId, count),
    onSuccess: async (data) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['events'] }),
        queryClient.invalidateQueries({ queryKey: ['bookings', 'me'] }),
      ]);
      showToast(
        `Confirmed ${data.booking.tickets} ${data.booking.tickets === 1 ? 'ticket' : 'tickets'} for ${data.booking.event.name}`,
        'success',
      );
      onClose();
    },
    onError: (err) => {
      setErrorMessage(err instanceof ApiError ? err.message : 'Unable to complete booking');
    },
  });

  if (!event) {
    return (
      <Sheet open={false} onClose={onClose} title="Event Details">
        <div />
      </Sheet>
    );
  }

  const currentMs = nowMs ?? Date.now();
  const hasStarted = new Date(event.startsAt).getTime() <= currentMs;
  const isSoldOut = event.seatsAvailable <= 0;
  const isDisabled = hasStarted || isSoldOut;

  const disabledReason = hasStarted
    ? 'Event has already started'
    : isSoldOut
      ? 'Sold out — no seats remaining'
      : null;

  const totalCents = event.ticketPriceCents * tickets;

  return (
    <Sheet open={Boolean(event)} onClose={onClose} title={event.name} maxWidthClass="sm:max-w-lg">
      <div className="space-y-5">
        <div className="overflow-hidden rounded-card">
          <CategoryArtwork category={event.category} code={event.code} heightClass="h-40">
            <span className="absolute right-3.5 top-3.5 rounded-full bg-black/40 px-3 py-1 text-xs font-medium text-white backdrop-blur-md">
              {CATEGORY_LABELS[event.category] ?? event.category}
            </span>
          </CategoryArtwork>
        </div>

        <div className="space-y-2 rounded-card border border-border bg-surface-subtle/50 p-4 text-sm">
          <p className="flex items-center gap-2 text-ink">
            <Calendar className="h-4 w-4 text-accent" aria-hidden="true" />
            <span>{formatEventDateTime(event.startsAt)}</span>
          </p>
          <p className="flex items-center gap-2 text-ink-secondary">
            <MapPin className="h-4 w-4 text-ink-tertiary" aria-hidden="true" />
            <span>{event.venue}</span>
          </p>
          <p className="flex items-center gap-2 text-ink-secondary">
            <Ticket className="h-4 w-4 text-ink-tertiary" aria-hidden="true" />
            <span>
              {isSoldOut
                ? '0 seats remaining'
                : `${event.seatsAvailable} of ${event.totalSeats} seats available`}
            </span>
          </p>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="rounded-control border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
          >
            {errorMessage}
          </div>
        )}

        <div className="flex items-center justify-between rounded-card border border-border bg-surface p-4">
          <div>
            <p className="text-sm font-semibold text-ink">Tickets</p>
            <p className="text-xs text-ink-secondary">
              {formatCents(event.ticketPriceCents)} per ticket
            </p>
          </div>
          <Stepper
            value={tickets}
            min={1}
            max={Math.max(1, event.seatsAvailable)}
            disabled={isDisabled}
            onChange={setTickets}
            label="Tickets"
          />
        </div>

        <div className="flex items-center justify-between border-t border-border pt-4">
          <div>
            <p className="text-xs font-medium text-ink-secondary">Total</p>
            <p
              data-testid="booking-total"
              className="text-2xl font-semibold tracking-tight tabular-nums text-ink"
            >
              {formatCents(totalCents)}
            </p>
          </div>

          <Button
            size="lg"
            disabled={isDisabled || mutation.isPending}
            onClick={() => mutation.mutate({ eventId: event.id, count: tickets })}
          >
            {mutation.isPending ? 'Booking...' : 'Confirm Booking'}
          </Button>
        </div>

        {disabledReason && (
          <p
            role="status"
            data-testid="booking-disabled-reason"
            className="rounded-control bg-surface-subtle px-3.5 py-2.5 text-center text-xs font-medium text-ink-secondary"
          >
            {disabledReason}
          </p>
        )}
      </div>
    </Sheet>
  );
}
