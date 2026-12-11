import type { BookingWithEvent, EventCategory, EventEntity, Role, UserEntity } from './types.js';

export interface CreateUserInput {
  email: string;
  name: string;
  passwordHash: string;
  role: Role;
}

export interface UserRepository {
  findByEmail(email: string): Promise<UserEntity | null>;
  findById(id: string): Promise<UserEntity | null>;
  create(data: CreateUserInput): Promise<UserEntity>;
}

export interface CreateEventInput {
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: Date;
  ticketPriceCents: number;
  seatsAvailable: number;
}

export interface UpdateEventData {
  code?: string;
  name?: string;
  venue?: string;
  category?: EventCategory;
  startsAt?: Date;
  ticketPriceCents?: number;
  totalSeats?: number;
  seatsAvailable?: number;
}

export interface EventSearchQuery {
  now: Date;
  q?: string;
  category?: EventCategory;
  dateFrom?: Date;
  dateTo?: Date;
  priceMin?: number;
  priceMax?: number;
  page: number;
  limit: number;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResult<T> {
  items: T[];
  meta: PaginationMeta;
}

export interface EventRepository {
  findById(id: string): Promise<EventEntity | null>;
  findByCode(code: string): Promise<EventEntity | null>;
  create(data: CreateEventInput): Promise<EventEntity>;
  getConfirmedSoldSeats(eventId: string): Promise<number>;
  countConfirmedBookings(eventId: string): Promise<number>;
  update(id: string, data: UpdateEventData): Promise<EventEntity>;
  delete(id: string): Promise<void>;
  searchUpcoming(query: EventSearchQuery): Promise<PaginatedResult<EventEntity>>;
}

export interface BookingRepository {
  bookTicketsAtomic(params: {
    userId: string;
    eventId: string;
    tickets: number;
    now: Date;
  }): Promise<BookingWithEvent>;
  cancelBookingAtomic(params: {
    bookingId: string;
    userId: string;
    now: Date;
  }): Promise<BookingWithEvent>;
  addSeatsAtomic(eventId: string, seats: number): Promise<EventEntity>;
  findByUserId(userId: string): Promise<BookingWithEvent[]>;
}

export interface PasswordHasher {
  hash(plain: string): Promise<string>;
  compare(plain: string, hash: string): Promise<boolean>;
}

export interface TokenPayload {
  sub: string;
  email: string;
  role: Role;
}

export interface TokenService {
  sign(payload: TokenPayload): string;
  verify(token: string): TokenPayload;
}
