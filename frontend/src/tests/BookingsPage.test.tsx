import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MotionConfig } from 'framer-motion';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../api/client';
import { ToastProvider } from '../context/ToastContext';
import { BookingsPage } from '../pages/BookingsPage';
import type { BookingDto } from '../types/api';

function renderBookingsPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <MotionConfig reducedMotion="always">
      <QueryClientProvider client={client}>
        <ToastProvider>
          <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <BookingsPage />
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>
    </MotionConfig>,
  );
}

describe('BookingsPage and cancel flow', () => {
  const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const pastDate = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();

  const mockBookings: BookingDto[] = [
    {
      id: 'bk-upcoming',
      userId: 'u-1',
      eventId: 'e-1',
      tickets: 2,
      totalPriceCents: 19000,
      bookedAt: '2026-06-01T10:00:00.000Z',
      status: 'confirmed',
      cancelledAt: null,
      event: {
        id: 'e-1',
        code: 'UP-1',
        name: 'Upcoming Symphony',
        venue: 'Grand Hall',
        category: 'concert',
        startsAt: futureDate,
        ticketPriceCents: 9500,
        seatsAvailable: 20,
      },
    },
    {
      id: 'bk-past',
      userId: 'u-1',
      eventId: 'e-2',
      tickets: 1,
      totalPriceCents: 6000,
      bookedAt: '2026-05-01T10:00:00.000Z',
      status: 'confirmed',
      cancelledAt: null,
      event: {
        id: 'e-2',
        code: 'PST-1',
        name: 'Past Theatre Play',
        venue: 'Old Stage',
        category: 'theatre',
        startsAt: pastDate,
        ticketPriceCents: 6000,
        seatsAvailable: 0,
      },
    },
    {
      id: 'bk-cancelled',
      userId: 'u-1',
      eventId: 'e-3',
      tickets: 3,
      totalPriceCents: 15000,
      bookedAt: '2026-06-02T10:00:00.000Z',
      status: 'cancelled',
      cancelledAt: '2026-06-03T10:00:00.000Z',
      event: {
        id: 'e-3',
        code: 'CAN-1',
        name: 'Cancelled Derby',
        venue: 'Stadium',
        category: 'sports',
        startsAt: futureDate,
        ticketPriceCents: 5000,
        seatsAvailable: 50,
      },
    },
  ];

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('separates Upcoming, Past, and Cancelled bookings and exposes Cancel only on confirmed upcoming tickets', async () => {
    const user = userEvent.setup();
    vi.spyOn(apiClient, 'myBookings').mockResolvedValue({ bookings: mockBookings });
    const cancelSpy = vi.spyOn(apiClient, 'cancelBooking').mockResolvedValue({
      booking: {
        ...mockBookings[0]!,
        status: 'cancelled',
        cancelledAt: new Date().toISOString(),
      },
    });

    renderBookingsPage();

    expect(await screen.findByText('Upcoming Symphony')).toBeInTheDocument();
    expect(screen.queryByText('Past Theatre Play')).not.toBeInTheDocument();
    expect(screen.queryByText('Cancelled Derby')).not.toBeInTheDocument();

    const cancelBtn = screen.getByRole('button', {
      name: /Cancel booking for Upcoming Symphony/i,
    });
    expect(cancelBtn).toBeInTheDocument();

    await user.click(cancelBtn);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Confirm Cancel/i }));
    await waitFor(() => expect(cancelSpy).toHaveBeenCalledWith('bk-upcoming'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    // Check Past tab has no Cancel button
    await user.click(screen.getByRole('tab', { name: /Past/i }));
    expect(await screen.findByText('Past Theatre Play')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Cancel booking/i })).not.toBeInTheDocument();

    // Check Cancelled tab has no Cancel button
    await user.click(screen.getByRole('tab', { name: /Cancelled/i }));
    expect(await screen.findByText('Cancelled Derby')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Cancel booking/i })).not.toBeInTheDocument();
  });
});
