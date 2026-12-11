import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  EVENT_CATEGORIES,
  type CreateEventPayload,
  type EventDto,
  type UpdateEventPayload,
} from '../../types/api';
import { CATEGORY_LABELS, toDateTimeLocalValue } from '../../utils/format';
import { Button } from '../ui/Button';
import { Sheet } from '../ui/Sheet';

const eventFormSchema = z.object({
  code: z.string().trim().min(1, 'Event code is required').max(40),
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(140),
  venue: z.string().trim().min(2, 'Venue must be at least 2 characters').max(140),
  category: z.enum(EVENT_CATEGORIES),
  startsAtLocal: z.string().min(1, 'Start date and time are required'),
  priceDollars: z
    .string()
    .refine((val) => !Number.isNaN(Number(val)) && Number(val) >= 0, 'Enter a valid price'),
  seats: z.coerce.number().int('Seats must be a whole number').min(1, 'At least 1 seat required'),
});

type EventFormValues = z.infer<typeof eventFormSchema>;

interface EventFormSheetProps {
  open: boolean;
  editingEvent: EventDto | null;
  isSubmitting: boolean;
  serverError: string | null;
  onClose: () => void;
  onSubmitCreate: (payload: CreateEventPayload) => void;
  onSubmitUpdate: (id: string, payload: UpdateEventPayload) => void;
}

export function EventFormSheet({
  open,
  editingEvent,
  isSubmitting,
  serverError,
  onClose,
  onSubmitCreate,
  onSubmitUpdate,
}: EventFormSheetProps) {
  const isEditing = Boolean(editingEvent);

  const form = useForm<EventFormValues>({
    resolver: zodResolver(eventFormSchema),
    defaultValues: {
      code: '',
      name: '',
      venue: '',
      category: 'concert',
      startsAtLocal: '',
      priceDollars: '45.00',
      seats: 100,
    },
  });

  useEffect(() => {
    if (!open) return;
    if (editingEvent) {
      form.reset({
        code: editingEvent.code,
        name: editingEvent.name,
        venue: editingEvent.venue,
        category: editingEvent.category,
        startsAtLocal: toDateTimeLocalValue(editingEvent.startsAt),
        priceDollars: (editingEvent.ticketPriceCents / 100).toFixed(2),
        seats: editingEvent.totalSeats,
      });
    } else {
      const nextWeek = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      form.reset({
        code: '',
        name: '',
        venue: '',
        category: 'concert',
        startsAtLocal: toDateTimeLocalValue(nextWeek.toISOString()),
        priceDollars: '55.00',
        seats: 120,
      });
    }
  }, [open, editingEvent, form]);

  const handleSubmit = (values: EventFormValues) => {
    const startsAtIso = new Date(values.startsAtLocal).toISOString();
    const ticketPriceCents = Math.round(Number(values.priceDollars) * 100);

    if (editingEvent) {
      onSubmitUpdate(editingEvent.id, {
        code: values.code,
        name: values.name,
        venue: values.venue,
        category: values.category,
        startsAt: startsAtIso,
        ticketPriceCents,
        totalSeats: values.seats,
      });
    } else {
      onSubmitCreate({
        code: values.code,
        name: values.name,
        venue: values.venue,
        category: values.category,
        startsAt: startsAtIso,
        ticketPriceCents,
        seatsAvailable: values.seats,
      });
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={isEditing ? `Edit ${editingEvent?.code}` : 'Create New Event'}
      description={
        isEditing
          ? 'Total capacity cannot be lowered below seats already sold.'
          : 'Event codes are automatically normalized to uppercase.'
      }
      maxWidthClass="sm:max-w-xl"
    >
      <form onSubmit={form.handleSubmit(handleSubmit)} noValidate className="space-y-4">
        {serverError && (
          <div
            role="alert"
            className="rounded-control border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
          >
            {serverError}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="evt-code" className="block text-xs font-medium text-ink-secondary">
              Event Code
            </label>
            <input
              id="evt-code"
              type="text"
              placeholder="SYMPH-26"
              {...form.register('code')}
              className="mt-1 w-full rounded-control border border-border bg-surface px-3.5 py-2 font-mono text-sm uppercase text-ink"
            />
            {form.formState.errors.code && (
              <p className="mt-1 text-xs text-danger">{form.formState.errors.code.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="evt-category" className="block text-xs font-medium text-ink-secondary">
              Category
            </label>
            <select
              id="evt-category"
              {...form.register('category')}
              className="mt-1 w-full rounded-control border border-border bg-surface px-3.5 py-2 text-sm text-ink"
            >
              {EVENT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="evt-name" className="block text-xs font-medium text-ink-secondary">
            Event Name
          </label>
          <input
            id="evt-name"
            type="text"
            placeholder="Midnight Philharmonic Gala"
            {...form.register('name')}
            className="mt-1 w-full rounded-control border border-border bg-surface px-3.5 py-2 text-sm text-ink"
          />
          {form.formState.errors.name && (
            <p className="mt-1 text-xs text-danger">{form.formState.errors.name.message}</p>
          )}
        </div>

        <div>
          <label htmlFor="evt-venue" className="block text-xs font-medium text-ink-secondary">
            Venue
          </label>
          <input
            id="evt-venue"
            type="text"
            placeholder="Walt Disney Concert Hall, Los Angeles"
            {...form.register('venue')}
            className="mt-1 w-full rounded-control border border-border bg-surface px-3.5 py-2 text-sm text-ink"
          />
          {form.formState.errors.venue && (
            <p className="mt-1 text-xs text-danger">{form.formState.errors.venue.message}</p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="evt-starts" className="block text-xs font-medium text-ink-secondary">
              Starts At (Local)
            </label>
            <input
              id="evt-starts"
              type="datetime-local"
              {...form.register('startsAtLocal')}
              className="mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-ink"
            />
            {form.formState.errors.startsAtLocal && (
              <p className="mt-1 text-xs text-danger">
                {form.formState.errors.startsAtLocal.message}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="evt-price" className="block text-xs font-medium text-ink-secondary">
              Price (USD)
            </label>
            <input
              id="evt-price"
              type="number"
              step="0.01"
              min="0"
              {...form.register('priceDollars')}
              className="mt-1 w-full rounded-control border border-border bg-surface px-3.5 py-2 text-sm tabular-nums text-ink"
            />
            {form.formState.errors.priceDollars && (
              <p className="mt-1 text-xs text-danger">
                {form.formState.errors.priceDollars.message}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="evt-seats" className="block text-xs font-medium text-ink-secondary">
              {isEditing ? 'Total Capacity' : 'Initial Seats'}
            </label>
            <input
              id="evt-seats"
              type="number"
              min="1"
              step="1"
              {...form.register('seats')}
              className="mt-1 w-full rounded-control border border-border bg-surface px-3.5 py-2 text-sm tabular-nums text-ink"
            />
            {form.formState.errors.seats && (
              <p className="mt-1 text-xs text-danger">{form.formState.errors.seats.message}</p>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-border pt-4">
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Event'}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
