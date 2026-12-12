import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MotionConfig } from 'framer-motion';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient, setStoredToken, setUnauthorizedHandler } from '../api/client';
import { AdminRoute } from '../components/auth/RouteGuards';
import { AuthProvider } from '../context/AuthContext';
import { ThemeProvider, useTheme } from '../context/ThemeContext';
import { ToastProvider } from '../context/ToastContext';
import { AdminPage } from '../pages/AdminPage';
import { AuthPage } from '../pages/AuthPage';
import { DiscoverPage } from '../pages/DiscoverPage';
import type { EventDto } from '../types/api';

function renderInAppShell(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <MotionConfig reducedMotion="always">
      <ThemeProvider>
        <QueryClientProvider client={client}>
          <ToastProvider>
            <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
              <AuthProvider>{ui}</AuthProvider>
            </MemoryRouter>
          </ToastProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </MotionConfig>,
  );
}

describe('DiscoverPage, AuthPage, and AdminPage flows', () => {
  const futureA = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const futureB = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();

  const sampleEvents: EventDto[] = [
    {
      id: 'e-low',
      code: 'SYMPH-26',
      name: 'Midnight Philharmonic Gala',
      venue: 'Walt Disney Concert Hall',
      category: 'concert',
      startsAt: futureA,
      ticketPriceCents: 9500,
      totalSeats: 100,
      seatsAvailable: 3,
      createdAt: '2026-06-01T12:00:00.000Z',
      updatedAt: '2026-06-01T12:00:00.000Z',
    },
    {
      id: 'e-sold',
      code: 'JAZZ-0',
      name: 'Blue Note Quartet',
      venue: 'Blue Note Club',
      category: 'concert',
      startsAt: futureB,
      ticketPriceCents: 5400,
      totalSeats: 80,
      seatsAvailable: 0,
      createdAt: '2026-06-01T12:00:00.000Z',
      updatedAt: '2026-06-01T12:00:00.000Z',
    },
  ];

  beforeEach(() => {
    vi.restoreAllMocks();
    setStoredToken(null);
  });

  it('renders DiscoverPage cards with low-stock warning, sold out badge, and opens BookingSheet', async () => {
    const user = userEvent.setup();
    vi.spyOn(apiClient, 'listEvents').mockResolvedValue({
      events: sampleEvents,
      meta: { page: 1, limit: 9, total: 2, totalPages: 1 },
    });

    renderInAppShell(<DiscoverPage />);

    expect(await screen.findByText('Midnight Philharmonic Gala')).toBeInTheDocument();
    expect(screen.getByText('Only 3 left')).toBeInTheDocument();
    expect(screen.getByText('Sold out')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /View details for Blue Note Quartet/i }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.getByTestId('booking-disabled-reason')).toHaveTextContent(
      /Sold out — no seats remaining/i,
    );
  });

  it('validates AuthPage inputs inline and surfaces server error messages', async () => {
    const user = userEvent.setup();
    vi.spyOn(apiClient, 'login').mockRejectedValue(
      new ApiError(401, 'UNAUTHORIZED', 'Invalid email or password'),
    );

    renderInAppShell(<AuthPage />);

    await user.click(screen.getByRole('button', { name: 'Sign In' }));
    expect(await screen.findByText(/Enter a valid email address/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/^Email$/i), 'user@example.com');
    await user.type(screen.getByLabelText(/^Password$/i), 'WrongPassword1!');
    await user.click(screen.getByRole('button', { name: 'Sign In' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
  });

  it('displays duplicate code server error inline inside AdminPage create form', async () => {
    const user = userEvent.setup();
    vi.spyOn(apiClient, 'listEvents').mockResolvedValue({
      events: sampleEvents,
      meta: { page: 1, limit: 50, total: 2, totalPages: 1 },
    });
    vi.spyOn(apiClient, 'createEvent').mockRejectedValue(
      new ApiError(409, 'CONFLICT', 'Event code "SYMPH-26" already exists'),
    );

    renderInAppShell(<AdminPage />);

    const matches = await screen.findAllByText('Midnight Philharmonic Gala');
    expect(matches.length).toBeGreaterThanOrEqual(1);
    await user.click(screen.getByRole('button', { name: /New Event/i }));

    await user.type(screen.getByLabelText(/Event Code/i), 'symph-26');
    await user.type(screen.getByLabelText(/Event Name/i), 'Duplicate Show');
    await user.type(screen.getByLabelText(/Venue/i), 'Main Hall');
    await user.click(screen.getByRole('button', { name: /Create Event/i }));

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('Event code "SYMPH-26" already exists'),
    );
  });

  it('redirects non-admin USER away from AdminRoute and supports light/dark theme toggle', async () => {
    const user = userEvent.setup();
    setStoredToken('valid-token');
    vi.spyOn(apiClient, 'me').mockResolvedValue({
      user: {
        id: 'u-1',
        email: 'user@example.com',
        name: 'Normal User',
        role: 'USER',
        createdAt: '2026-06-01T00:00:00.000Z',
        updatedAt: '2026-06-01T00:00:00.000Z',
      },
    });

    function ThemeButton() {
      const { theme, toggleTheme } = useTheme();
      return (
        <button type="button" onClick={toggleTheme}>
          Theme: {theme}
        </button>
      );
    }

    renderInAppShell(
      <div>
        <ThemeButton />
        <AdminRoute>
          <div>Secret Admin Panel</div>
        </AdminRoute>
      </div>,
    );

    await waitFor(() => expect(screen.queryByText('Secret Admin Panel')).not.toBeInTheDocument());

    const themeBtn = screen.getByRole('button', { name: /Theme:/i });
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    await user.click(themeBtn);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    await user.click(themeBtn);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('invokes unauthorized handler on 401 API response from protected endpoint', async () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'Token expired' } }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await expect(apiClient.listEvents()).rejects.toThrow('Token expired');
    expect(handler).toHaveBeenCalledTimes(1);
    setUnauthorizedHandler(null);
  });
});
