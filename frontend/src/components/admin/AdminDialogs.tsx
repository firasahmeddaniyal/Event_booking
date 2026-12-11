import { useEffect, useState } from 'react';
import type { EventDto } from '../../types/api';
import { Button } from '../ui/Button';
import { Sheet } from '../ui/Sheet';
import { Stepper } from '../ui/Stepper';

interface AddSeatsDialogProps {
  event: EventDto | null;
  isPending: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onConfirm: (eventId: string, seats: number) => void;
}

export function AddSeatsDialog({
  event,
  isPending,
  errorMessage,
  onClose,
  onConfirm,
}: AddSeatsDialogProps) {
  const [seats, setSeats] = useState(10);

  useEffect(() => {
    setSeats(10);
  }, [event?.id]);

  return (
    <Sheet
      open={Boolean(event)}
      onClose={onClose}
      title="Add Capacity"
      description={event ? `Add additional seats to ${event.name} (${event.code}).` : undefined}
      maxWidthClass="sm:max-w-md"
    >
      {event && (
        <div className="space-y-5">
          <div className="flex items-center justify-between rounded-control border border-border bg-surface-subtle/60 p-4">
            <div>
              <p className="text-sm font-medium text-ink">Additional Seats</p>
              <p className="text-xs text-ink-secondary">
                Current: {event.seatsAvailable} available / {event.totalSeats} total
              </p>
            </div>
            <Stepper value={seats} min={1} max={500} onChange={setSeats} label="Seats" />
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
              Cancel
            </Button>
            <Button disabled={isPending} onClick={() => onConfirm(event.id, seats)}>
              {isPending ? 'Adding...' : `Add ${seats} Seats`}
            </Button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

interface DeleteConfirmDialogProps {
  event: EventDto | null;
  isPending: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onConfirm: (eventId: string) => void;
}

export function DeleteConfirmDialog({
  event,
  isPending,
  errorMessage,
  onClose,
  onConfirm,
}: DeleteConfirmDialogProps) {
  return (
    <Sheet
      open={Boolean(event)}
      onClose={onClose}
      title="Delete Event"
      description={event ? `Permanently delete ${event.name} (${event.code})?` : undefined}
      maxWidthClass="sm:max-w-md"
    >
      {event && (
        <div className="space-y-5">
          <p className="text-sm text-ink-secondary">
            Events with existing confirmed bookings cannot be deleted and will return a conflict
            warning.
          </p>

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
              Cancel
            </Button>
            <Button variant="danger" disabled={isPending} onClick={() => onConfirm(event.id)}>
              {isPending ? 'Deleting...' : 'Delete Event'}
            </Button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
