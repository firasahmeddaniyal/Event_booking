import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, Pencil, Plus, PlusCircle, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ApiError, apiClient } from '../api/client';
import { AddSeatsDialog, DeleteConfirmDialog } from '../components/admin/AdminDialogs';
import { EventFormSheet } from '../components/admin/EventFormSheet';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { useToast } from '../context/ToastContext';
import type { CreateEventPayload, EventDto, UpdateEventPayload } from '../types/api';
import { CATEGORY_LABELS, formatCents, formatEventDateTime } from '../utils/format';

export function AdminPage() {
  const [formOpen, setFormOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<EventDto | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [addSeatsTarget, setAddSeatsTarget] = useState<EventDto | null>(null);
  const [addSeatsError, setAddSeatsError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<EventDto | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const { data, isLoading } = useQuery({
    queryKey: ['events', 'admin'],
    queryFn: () => apiClient.listEvents({ page: 1, limit: 50 }),
  });

  const invalidateEvents = () => queryClient.invalidateQueries({ queryKey: ['events'] });

  const createMutation = useMutation({
    mutationFn: (payload: CreateEventPayload) => apiClient.createEvent(payload),
    onSuccess: async (res) => {
      await invalidateEvents();
      showToast(`Created ${res.event.name}`, 'success');
      setFormOpen(false);
      setFormError(null);
    },
    onError: (err) =>
      setFormError(err instanceof ApiError ? err.message : 'Failed to create event'),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateEventPayload }) =>
      apiClient.updateEvent(id, payload),
    onSuccess: async (res) => {
      await invalidateEvents();
      showToast(`Updated ${res.event.name}`, 'success');
      setFormOpen(false);
      setEditingEvent(null);
      setFormError(null);
    },
    onError: (err) =>
      setFormError(err instanceof ApiError ? err.message : 'Failed to update event'),
  });

  const addSeatsMutation = useMutation({
    mutationFn: ({ id, seats }: { id: string; seats: number }) => apiClient.addSeats(id, seats),
    onSuccess: async (res) => {
      await invalidateEvents();
      showToast(`Updated capacity for ${res.event.name}`, 'success');
      setAddSeatsTarget(null);
      setAddSeatsError(null);
    },
    onError: (err) =>
      setAddSeatsError(err instanceof ApiError ? err.message : 'Failed to add seats'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiClient.deleteEvent(id),
    onSuccess: async () => {
      await invalidateEvents();
      showToast('Event deleted', 'success');
      setDeleteTarget(null);
      setDeleteError(null);
    },
    onError: (err) =>
      setDeleteError(err instanceof ApiError ? err.message : 'Failed to delete event'),
  });

  const events = data?.events ?? [];
  const totalSeatsOpen = events.reduce((acc, ev) => acc + ev.seatsAvailable, 0);
  const lowStockCount = events.filter((ev) => ev.seatsAvailable <= 5).length;

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-accent">
            Administration
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
            Event Console
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Manage upcoming events, capacity expansions, and ticket pricing.
          </p>
        </div>

        <Button
          onClick={() => {
            setEditingEvent(null);
            setFormError(null);
            setFormOpen(true);
          }}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          New Event
        </Button>
      </div>

      <section aria-label="Inventory summary" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-card border border-border bg-surface p-5 shadow-card">
          <p className="text-xs font-medium text-ink-secondary">Upcoming Events</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-ink">{events.length}</p>
        </div>
        <div className="rounded-card border border-border bg-surface p-5 shadow-card">
          <p className="text-xs font-medium text-ink-secondary">Open Inventory</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-ink">
            {totalSeatsOpen.toLocaleString()} seats
          </p>
        </div>
        <div className="rounded-card border border-border bg-surface p-5 shadow-card">
          <p className="text-xs font-medium text-ink-secondary">Low / Sold Out</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-warning">{lowStockCount}</p>
        </div>
      </section>

      {isLoading ? (
        <div className="space-y-3 rounded-card border border-border bg-surface p-6 shadow-card">
          {Array.from({ length: 4 }, (_, idx) => (
            <div key={idx} className="h-12 animate-pulse rounded-control bg-surface-subtle" />
          ))}
        </div>
      ) : events.length === 0 ? (
        <EmptyState
          icon={Calendar}
          title="No upcoming events"
          description="Create your first event to start accepting reservations."
          action={
            <Button
              onClick={() => {
                setEditingEvent(null);
                setFormError(null);
                setFormOpen(true);
              }}
            >
              Create Event
            </Button>
          }
        />
      ) : (
        <>
          <div className="space-y-3 md:hidden">
            {events.map((ev) => (
              <article
                key={ev.id}
                className="rounded-card border border-border bg-surface p-4 shadow-card"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="rounded-md bg-surface-subtle px-2 py-0.5 font-mono text-[11px] font-semibold text-ink-secondary">
                      {ev.code}
                    </span>
                    <h2 className="mt-1.5 font-semibold text-ink">{ev.name}</h2>
                    <p className="text-xs text-ink-secondary">{ev.venue}</p>
                  </div>
                  <span className="font-semibold tabular-nums text-ink">
                    {formatCents(ev.ticketPriceCents)}
                  </span>
                </div>
                <div className="mt-3 flex items-center justify-between text-xs text-ink-secondary">
                  <span>{formatEventDateTime(ev.startsAt)}</span>
                  <span className="tabular-nums">
                    <strong
                      className={
                        ev.seatsAvailable === 0
                          ? 'text-danger'
                          : ev.seatsAvailable <= 5
                            ? 'text-warning'
                            : 'text-ink'
                      }
                    >
                      {ev.seatsAvailable}
                    </strong>{' '}
                    / {ev.totalSeats} seats
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2 border-t border-border pt-3">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setAddSeatsError(null);
                      setAddSeatsTarget(ev);
                    }}
                  >
                    <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    Seats
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setEditingEvent(ev);
                      setFormError(null);
                      setFormOpen(true);
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-danger hover:bg-danger/10 hover:text-danger"
                    onClick={() => {
                      setDeleteError(null);
                      setDeleteTarget(ev);
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Delete
                  </Button>
                </div>
              </article>
            ))}
          </div>

          <div className="hidden overflow-hidden rounded-card border border-border bg-surface shadow-card md:block">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-subtle/50 text-xs font-semibold uppercase tracking-wider text-ink-secondary">
                    <th className="px-5 py-3.5">Event</th>
                    <th className="px-4 py-3.5">Category</th>
                    <th className="px-4 py-3.5">Starts At</th>
                    <th className="px-4 py-3.5">Price</th>
                    <th className="px-4 py-3.5">Seats</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {events.map((ev) => (
                    <tr key={ev.id} className="transition hover:bg-surface-subtle/30">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2.5">
                          <span className="shrink-0 whitespace-nowrap rounded-md bg-surface-subtle px-2 py-0.5 font-mono text-[11px] font-semibold text-ink-secondary">
                            {ev.code}
                          </span>
                          <div>
                            <p className="font-semibold text-ink">{ev.name}</p>
                            <p className="text-xs text-ink-secondary">{ev.venue}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4 text-xs font-medium text-ink-secondary">
                        {CATEGORY_LABELS[ev.category] ?? ev.category}
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 text-xs text-ink-secondary">
                        {formatEventDateTime(ev.startsAt)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 font-medium tabular-nums text-ink">
                        {formatCents(ev.ticketPriceCents)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 tabular-nums">
                        <span
                          className={`font-semibold ${
                            ev.seatsAvailable === 0
                              ? 'text-danger'
                              : ev.seatsAvailable <= 5
                                ? 'text-warning'
                                : 'text-ink'
                          }`}
                        >
                          {ev.seatsAvailable}
                        </span>
                        <span className="text-xs text-ink-tertiary"> / {ev.totalSeats}</span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={`Add seats to ${ev.name}`}
                            onClick={() => {
                              setAddSeatsError(null);
                              setAddSeatsTarget(ev);
                            }}
                          >
                            <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            Seats
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={`Edit ${ev.name}`}
                            onClick={() => {
                              setEditingEvent(ev);
                              setFormError(null);
                              setFormOpen(true);
                            }}
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            Edit
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={`Delete ${ev.name}`}
                            className="text-danger hover:bg-danger/10 hover:text-danger"
                            onClick={() => {
                              setDeleteError(null);
                              setDeleteTarget(ev);
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Delete
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      <EventFormSheet
        open={formOpen}
        editingEvent={editingEvent}
        isSubmitting={createMutation.isPending || updateMutation.isPending}
        serverError={formError}
        onClose={() => {
          setFormOpen(false);
          setEditingEvent(null);
          setFormError(null);
        }}
        onSubmitCreate={(payload) => createMutation.mutate(payload)}
        onSubmitUpdate={(id, payload) => updateMutation.mutate({ id, payload })}
      />

      <AddSeatsDialog
        event={addSeatsTarget}
        isPending={addSeatsMutation.isPending}
        errorMessage={addSeatsError}
        onClose={() => {
          setAddSeatsTarget(null);
          setAddSeatsError(null);
        }}
        onConfirm={(id, seats) => addSeatsMutation.mutate({ id, seats })}
      />

      <DeleteConfirmDialog
        event={deleteTarget}
        isPending={deleteMutation.isPending}
        errorMessage={deleteError}
        onClose={() => {
          setDeleteTarget(null);
          setDeleteError(null);
        }}
        onConfirm={(id) => deleteMutation.mutate(id)}
      />
    </div>
  );
}
