import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ticket } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, apiClient } from '../api/client';
import { CancelDialog } from '../components/bookings/CancelDialog';
import { WalletTicketCard } from '../components/bookings/WalletTicketCard';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { TicketCardSkeleton } from '../components/ui/Skeleton';
import { useToast } from '../context/ToastContext';
import type { BookingDto } from '../types/api';

type BookingTab = 'upcoming' | 'past' | 'cancelled';

export function BookingsPage() {
  const [tab, setTab] = useState<BookingTab>('upcoming');
  const [targetBooking, setTargetBooking] = useState<BookingDto | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['bookings', 'me'],
    queryFn: () => apiClient.myBookings(),
  });

  const cancelMutation = useMutation({
    mutationFn: (bookingId: string) => apiClient.cancelBooking(bookingId),
    onMutate: async (bookingId) => {
      await queryClient.cancelQueries({ queryKey: ['bookings', 'me'] });
      const previous = queryClient.getQueryData<{ bookings: BookingDto[] }>(['bookings', 'me']);
      if (previous) {
        queryClient.setQueryData<{ bookings: BookingDto[] }>(['bookings', 'me'], {
          bookings: previous.bookings.map((b) =>
            b.id === bookingId
              ? { ...b, status: 'cancelled', cancelledAt: new Date().toISOString() }
              : b,
          ),
        });
      }
      return { previous };
    },
    onSuccess: (res) => {
      showToast(`Cancelled reservation for ${res.booking.event.name}`, 'success');
      setTargetBooking(null);
      setCancelError(null);
    },
    onError: (err, _bookingId, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['bookings', 'me'], context.previous);
      }
      setCancelError(err instanceof ApiError ? err.message : 'Unable to cancel booking');
    },
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['bookings', 'me'] }),
        queryClient.invalidateQueries({ queryKey: ['events'] }),
      ]);
    },
  });

  const grouped = useMemo(() => {
    const nowMs = Date.now();
    const all = data?.bookings ?? [];
    const upcoming: BookingDto[] = [];
    const past: BookingDto[] = [];
    const cancelled: BookingDto[] = [];

    for (const item of all) {
      if (item.status === 'cancelled') {
        cancelled.push(item);
      } else if (new Date(item.event.startsAt).getTime() > nowMs) {
        upcoming.push(item);
      } else {
        past.push(item);
      }
    }
    return { upcoming, past, cancelled };
  }, [data?.bookings]);

  const activeItems = grouped[tab];

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-accent">Wallet</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
            My Tickets
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            View passes, snapshotted totals, and manage upcoming reservations.
          </p>
        </div>

        <SegmentedControl
          ariaLabel="Filter bookings by status"
          layoutGroupId="bookings-tab"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'upcoming', label: 'Upcoming', badge: grouped.upcoming.length },
            { value: 'past', label: 'Past', badge: grouped.past.length },
            { value: 'cancelled', label: 'Cancelled', badge: grouped.cancelled.length },
          ]}
        />
      </div>

      {isError ? (
        <EmptyState
          icon={Ticket}
          title="Could not load your tickets"
          description={error instanceof Error ? error.message : 'Please try again.'}
          action={<Button onClick={() => void refetch()}>Retry</Button>}
        />
      ) : isLoading ? (
        <div aria-label="Loading tickets" className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {Array.from({ length: 4 }, (_, idx) => (
            <TicketCardSkeleton key={idx} />
          ))}
        </div>
      ) : activeItems.length === 0 ? (
        <EmptyState
          icon={Ticket}
          title={`No ${tab} tickets`}
          description={
            tab === 'upcoming'
              ? 'Ready for a night out? Browse upcoming events to reserve your seats.'
              : tab === 'past'
                ? 'Events you attend will appear here after they conclude.'
                : 'Cancelled bookings are archived here for your records.'
          }
          action={
            tab === 'upcoming' ? (
              <Link to="/">
                <Button>Browse Events</Button>
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {activeItems.map((booking) => (
            <WalletTicketCard
              key={booking.id}
              booking={booking}
              onRequestCancel={(item) => {
                setCancelError(null);
                setTargetBooking(item);
              }}
            />
          ))}
        </div>
      )}

      <CancelDialog
        booking={targetBooking}
        isPending={cancelMutation.isPending}
        errorMessage={cancelError}
        onClose={() => {
          setTargetBooking(null);
          setCancelError(null);
        }}
        onConfirm={(booking) => cancelMutation.mutate(booking.id)}
      />
    </div>
  );
}
