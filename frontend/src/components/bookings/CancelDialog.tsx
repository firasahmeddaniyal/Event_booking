import type { BookingDto } from '../../types/api';
import { formatCents } from '../../utils/format';
import { Button } from '../ui/Button';
import { Sheet } from '../ui/Sheet';

interface CancelDialogProps {
  booking: BookingDto | null;
  isPending: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onConfirm: (booking: BookingDto) => void;
}

export function CancelDialog({
  booking,
  isPending,
  errorMessage,
  onClose,
  onConfirm,
}: CancelDialogProps) {
  return (
    <Sheet
      open={Boolean(booking)}
      onClose={onClose}
      title="Cancel Reservation"
      description={
        booking
          ? `Cancel ${booking.tickets} ${booking.tickets === 1 ? 'ticket' : 'tickets'} for ${booking.event.name}?`
          : undefined
      }
      maxWidthClass="sm:max-w-md"
    >
      {booking && (
        <div className="space-y-5">
          <div className="rounded-control border border-border bg-surface-subtle/60 p-4 text-sm text-ink-secondary">
            Your seats will be released back to availability immediately. Snapshotted booking value:{' '}
            <strong className="text-ink">{formatCents(booking.totalPriceCents)}</strong>.
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="rounded-control border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
            >
              {errorMessage}
            </div>
          )}

          <div className="flex items-center justify-end gap-3">
            <Button variant="secondary" onClick={onClose} disabled={isPending}>
              Keep Tickets
            </Button>
            <Button variant="danger" disabled={isPending} onClick={() => onConfirm(booking)}>
              {isPending ? 'Cancelling...' : 'Confirm Cancel'}
            </Button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
