import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MotionConfig } from 'framer-motion';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient } from '../api/client';
import { BookingSheet } from '../components/events/BookingSheet';
import { ToastProvider } from '../context/ToastContext';
import type { EventDto } from '../types/api';

function renderWithProviders(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <MotionConfig reducedMotion="always">
      <QueryClientProvider client={client}>
        <ToastProvider>{ui}</ToastProvider>
      </QueryClientProvider>
    </MotionConfig>,
  );
}

const baseEvent: EventDto = {
  id: 'evt-1',
  code: 'SYMPH-26',
  name: 'Midnight Philharmonic Gala',
  venue: 'Walt Disney Concert Hall',
  category: 'concert',
  startsAt: '2026-07-15T20:00:00.000Z',
  ticketPriceCents: 4500,
  totalSeats: 100,
  seatsAvailable: 3,
  createdAt: '2026-06-01T12:00:00.000Z',
  updatedAt: '2026-06-01T12:00:00.000Z',
};

describe('BookingSheet', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('bounds ticket stepper between 1 and seatsAvailable, updates live total, and submits booking', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const bookSpy = vi.spyOn(apiClient, 'bookEvent').mockResolvedValue({
      booking: {
        id: 'bk-1',
        userId: 'usr-1',
        eventId: 'evt-1',
        tickets: 2,
        totalPriceCents: 9000,
        bookedAt: '2026-06-01T12:00:00.000Z',
        status: 'confirmed',
        cancelledAt: null,
        event: {
          id: 'evt-1',
          code: 'SYMPH-26',
          name: 'Midnight Philharmonic Gala',
          venue: 'Walt Disney Concert Hall',
          category: 'concert',
          startsAt: '2026-07-15T20:00:00.000Z',
          ticketPriceCents: 4500,
          seatsAvailable: 1,
        },
      },
    });

    renderWithProviders(
      <BookingSheet
        event={baseEvent}
        onClose={onClose}
        nowMs={Date.parse('2026-06-01T12:00:00.000Z')}
      />,
    );

    const dec = screen.getByRole('button', { name: /decrease tickets/i });
    const inc = screen.getByRole('button', { name: /increase tickets/i });

    expect(dec).toBeDisabled();
    expect(screen.getByTestId('stepper-value')).toHaveTextContent('1');
    expect(screen.getByTestId('booking-total')).toHaveTextContent('$45.00');

    await user.click(inc);
    expect(screen.getByTestId('stepper-value')).toHaveTextContent('2');
    expect(screen.getByTestId('booking-total')).toHaveTextContent('$90.00');

    await user.click(inc);
    expect(screen.getByTestId('stepper-value')).toHaveTextContent('3');
    expect(screen.getByTestId('booking-total')).toHaveTextContent('$135.00');
    expect(inc).toBeDisabled();

    await user.click(dec);
    expect(screen.getByTestId('stepper-value')).toHaveTextContent('2');

    await user.click(screen.getByRole('button', { name: /confirm booking/i }));

    await waitFor(() => expect(bookSpy).toHaveBeenCalledWith('evt-1', 2));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('disables booking and displays clear reason when event is sold out', () => {
    renderWithProviders(
      <BookingSheet
        event={{ ...baseEvent, seatsAvailable: 0 }}
        onClose={vi.fn()}
        nowMs={Date.parse('2026-06-01T12:00:00.000Z')}
      />,
    );

    expect(screen.getByRole('button', { name: /confirm booking/i })).toBeDisabled();
    expect(screen.getByTestId('booking-disabled-reason')).toHaveTextContent(
      /Sold out — no seats remaining/i,
    );
  });

  it('disables booking and displays clear reason when event has already started', () => {
    renderWithProviders(
      <BookingSheet
        event={baseEvent}
        onClose={vi.fn()}
        nowMs={Date.parse('2026-07-15T20:05:00.000Z')}
      />,
    );

    expect(screen.getByRole('button', { name: /confirm booking/i })).toBeDisabled();
    expect(screen.getByTestId('booking-disabled-reason')).toHaveTextContent(
      /Event has already started/i,
    );
  });

  it('shows inline error alert if booking request fails', async () => {
    const user = userEvent.setup();
    vi.spyOn(apiClient, 'bookEvent').mockRejectedValue(
      new ApiError(409, 'CONFLICT', 'Only 1 seats available'),
    );

    renderWithProviders(
      <BookingSheet
        event={baseEvent}
        onClose={vi.fn()}
        nowMs={Date.parse('2026-06-01T12:00:00.000Z')}
      />,
    );

    await user.click(screen.getByRole('button', { name: /confirm booking/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Only 1 seats available');
  });
});
