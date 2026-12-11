export type Role = 'USER' | 'ADMIN';

export const EVENT_CATEGORIES = ['concert', 'conference', 'sports', 'theatre'] as const;
export type EventCategory = (typeof EVENT_CATEGORIES)[number];

export type BookingStatus = 'confirmed' | 'cancelled';

export interface UserDto {
  id: string;
  email: string;
  name: string;
  role: Role;
  createdAt: string;
  updatedAt: string;
}

export interface AuthResponse {
  token: string;
  user: UserDto;
}

export interface EventDto {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: string;
  ticketPriceCents: number;
  totalSeats: number;
  seatsAvailable: number;
  createdAt: string;
  updatedAt: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface EventsListResponse {
  events: EventDto[];
  meta: PaginationMeta;
}

export interface EventResponse {
  event: EventDto;
}

export interface BookingEventSummary {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: string;
  ticketPriceCents: number;
  seatsAvailable: number;
}

export interface BookingDto {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  totalPriceCents: number;
  bookedAt: string;
  status: BookingStatus;
  cancelledAt: string | null;
  event: BookingEventSummary;
}

export interface BookingsListResponse {
  bookings: BookingDto[];
}

export interface BookingResponse {
  booking: BookingDto;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface EventSearchParams {
  q?: string;
  category?: EventCategory;
  dateFrom?: string;
  dateTo?: string;
  priceMin?: number;
  priceMax?: number;
  page?: number;
  limit?: number;
}

export interface CreateEventPayload {
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: string;
  ticketPriceCents: number;
  seatsAvailable: number;
}

export interface UpdateEventPayload {
  code?: string;
  name?: string;
  venue?: string;
  category?: EventCategory;
  startsAt?: string;
  ticketPriceCents?: number;
  totalSeats?: number;
}
