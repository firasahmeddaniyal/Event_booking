import type {
  ApiErrorBody,
  AuthResponse,
  BookingResponse,
  BookingsListResponse,
  CreateEventPayload,
  EventResponse,
  EventSearchParams,
  EventsListResponse,
  UpdateEventPayload,
  UserDto,
} from '../types/api';

const BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '/api';
const TOKEN_KEY = 'eventpass-token';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

type UnauthorizedHandler = () => void;
let onUnauthorized: UnauthorizedHandler | null = null;

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  onUnauthorized = handler;
}

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

async function request<T>(
  path: string,
  init: RequestInit = {},
  skipAuthRedirect = false,
): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers,
  });

  if (!response.ok) {
    let body: ApiErrorBody | null = null;
    try {
      body = (await response.json()) as ApiErrorBody;
    } catch {
      body = null;
    }

    const code = body?.error?.code ?? 'REQUEST_FAILED';
    const message = body?.error?.message ?? `Request failed (${response.status})`;
    const details = body?.error?.details;

    if (response.status === 401 && !skipAuthRedirect) {
      onUnauthorized?.();
    }

    throw new ApiError(response.status, code, message, details);
  }

  return (await response.json()) as T;
}

function toQueryString(params: EventSearchParams): string {
  const sp = new URLSearchParams();
  if (params.q) sp.set('q', params.q);
  if (params.category) sp.set('category', params.category);
  if (params.dateFrom) sp.set('dateFrom', params.dateFrom);
  if (params.dateTo) sp.set('dateTo', params.dateTo);
  if (params.priceMin !== undefined) sp.set('priceMin', String(params.priceMin));
  if (params.priceMax !== undefined) sp.set('priceMax', String(params.priceMax));
  if (params.page !== undefined) sp.set('page', String(params.page));
  if (params.limit !== undefined) sp.set('limit', String(params.limit));
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

export const apiClient = {
  register(payload: { name: string; email: string; password: string }): Promise<AuthResponse> {
    return request<AuthResponse>(
      '/auth/register',
      { method: 'POST', body: JSON.stringify(payload) },
      true,
    );
  },

  login(payload: { email: string; password: string }): Promise<AuthResponse> {
    return request<AuthResponse>(
      '/auth/login',
      { method: 'POST', body: JSON.stringify(payload) },
      true,
    );
  },

  me(): Promise<{ user: UserDto }> {
    return request<{ user: UserDto }>('/auth/me', {}, true);
  },

  listEvents(params: { page?: number; limit?: number } = {}): Promise<EventsListResponse> {
    return request<EventsListResponse>(`/events${toQueryString(params)}`);
  },

  searchEvents(params: EventSearchParams): Promise<EventsListResponse> {
    return request<EventsListResponse>(`/events/search${toQueryString(params)}`);
  },

  createEvent(payload: CreateEventPayload): Promise<EventResponse> {
    return request<EventResponse>('/events', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateEvent(id: string, payload: UpdateEventPayload): Promise<EventResponse> {
    return request<EventResponse>(`/events/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  deleteEvent(id: string): Promise<{ deleted: boolean; id: string }> {
    return request<{ deleted: boolean; id: string }>(`/events/${id}`, {
      method: 'DELETE',
    });
  },

  bookEvent(id: string, tickets: number): Promise<BookingResponse> {
    return request<BookingResponse>(`/events/${id}/book`, {
      method: 'POST',
      body: JSON.stringify({ tickets }),
    });
  },

  addSeats(id: string, seats: number): Promise<EventResponse> {
    return request<EventResponse>(`/events/${id}/add-seats`, {
      method: 'POST',
      body: JSON.stringify({ seats }),
    });
  },

  myBookings(): Promise<BookingsListResponse> {
    return request<BookingsListResponse>('/bookings/me');
  },

  cancelBooking(id: string): Promise<BookingResponse> {
    return request<BookingResponse>(`/bookings/${id}/cancel`, {
      method: 'POST',
    });
  },
};
