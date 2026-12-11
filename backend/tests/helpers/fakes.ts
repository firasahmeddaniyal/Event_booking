import { randomUUID } from 'node:crypto';
import { ConflictError, ForbiddenError, NotFoundError } from '../../src/domain/errors.js';
import type {
  BookingRepository,
  CreateEventInput,
  CreateUserInput,
  EventRepository,
  EventSearchQuery,
  PaginatedResult,
  PasswordHasher,
  TokenPayload,
  TokenService,
  UpdateEventData,
  UserRepository,
} from '../../src/domain/ports.js';
import type {
  BookingEntity,
  BookingWithEvent,
  EventEntity,
  UserEntity,
} from '../../src/domain/types.js';

export class FakeUserRepository implements UserRepository {
  public users: UserEntity[] = [];

  async findByEmail(email: string): Promise<UserEntity | null> {
    return this.users.find((u) => u.email === email) ?? null;
  }

  async findById(id: string): Promise<UserEntity | null> {
    return this.users.find((u) => u.id === id) ?? null;
  }

  async create(data: CreateUserInput): Promise<UserEntity> {
    const now = new Date();
    const user: UserEntity = {
      id: randomUUID(),
      email: data.email,
      name: data.name,
      passwordHash: data.passwordHash,
      role: data.role,
      createdAt: now,
      updatedAt: now,
    };
    this.users.push(user);
    return user;
  }
}

export class FakeEventRepository implements EventRepository {
  public events: EventEntity[] = [];
  private soldSeatsMap = new Map<string, number>();
  private confirmedCountMap = new Map<string, number>();

  setSoldSeatsForTest(eventId: string, sold: number): void {
    this.soldSeatsMap.set(eventId, sold);
    const ev = this.events.find((e) => e.id === eventId);
    if (ev) {
      ev.seatsAvailable = ev.totalSeats - sold;
    }
  }

  setConfirmedBookingCountForTest(eventId: string, count: number): void {
    this.confirmedCountMap.set(eventId, count);
  }

  async findById(id: string): Promise<EventEntity | null> {
    return this.events.find((e) => e.id === id) ?? null;
  }

  async findByCode(code: string): Promise<EventEntity | null> {
    return this.events.find((e) => e.code === code) ?? null;
  }

  async create(data: CreateEventInput): Promise<EventEntity> {
    const now = new Date();
    const event: EventEntity = {
      id: randomUUID(),
      code: data.code,
      name: data.name,
      venue: data.venue,
      category: data.category,
      startsAt: data.startsAt,
      ticketPriceCents: data.ticketPriceCents,
      totalSeats: data.seatsAvailable,
      seatsAvailable: data.seatsAvailable,
      createdAt: now,
      updatedAt: now,
    };
    this.events.push(event);
    return event;
  }

  async getConfirmedSoldSeats(eventId: string): Promise<number> {
    return this.soldSeatsMap.get(eventId) ?? 0;
  }

  async countConfirmedBookings(eventId: string): Promise<number> {
    return this.confirmedCountMap.get(eventId) ?? 0;
  }

  async update(id: string, data: UpdateEventData): Promise<EventEntity> {
    const idx = this.events.findIndex((e) => e.id === id);
    if (idx === -1) {
      throw new Error('Event not found');
    }
    const existing = this.events[idx]!;
    const updated: EventEntity = {
      ...existing,
      ...data,
      updatedAt: new Date(),
    };
    this.events[idx] = updated;
    return updated;
  }

  async delete(id: string): Promise<void> {
    this.events = this.events.filter((e) => e.id !== id);
  }

  async searchUpcoming(query: EventSearchQuery): Promise<PaginatedResult<EventEntity>> {
    const filtered = this.events
      .filter((e) => e.startsAt.getTime() > query.now.getTime())
      .filter((e) => {
        if (query.q) {
          const needle = query.q.toLowerCase();
          if (!e.name.toLowerCase().includes(needle) && !e.venue.toLowerCase().includes(needle)) {
            return false;
          }
        }
        if (query.category && e.category !== query.category) return false;
        if (query.dateFrom && e.startsAt.getTime() < query.dateFrom.getTime()) return false;
        if (query.dateTo && e.startsAt.getTime() > query.dateTo.getTime()) return false;
        if (query.priceMin !== undefined && e.ticketPriceCents < query.priceMin) return false;
        if (query.priceMax !== undefined && e.ticketPriceCents > query.priceMax) return false;
        return true;
      })
      .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());

    const total = filtered.length;
    const totalPages = total === 0 ? 0 : Math.ceil(total / query.limit);
    const start = (query.page - 1) * query.limit;
    return {
      items: filtered.slice(start, start + query.limit),
      meta: { page: query.page, limit: query.limit, total, totalPages },
    };
  }
}

export class FakeBookingRepository implements BookingRepository {
  public bookings: BookingEntity[] = [];

  constructor(private readonly eventRepo: FakeEventRepository) {}

  async bookTicketsAtomic(params: {
    userId: string;
    eventId: string;
    tickets: number;
    now: Date;
  }): Promise<BookingWithEvent> {
    const event = await this.eventRepo.findById(params.eventId);
    if (!event) {
      throw new NotFoundError('Event not found');
    }
    if (event.startsAt.getTime() <= params.now.getTime()) {
      throw new ConflictError('Cannot book tickets for an event that has already started');
    }
    if (event.seatsAvailable < params.tickets) {
      throw new ConflictError('Not enough seats available');
    }

    event.seatsAvailable -= params.tickets;
    const booking: BookingEntity = {
      id: randomUUID(),
      userId: params.userId,
      eventId: params.eventId,
      tickets: params.tickets,
      totalPriceCents: event.ticketPriceCents * params.tickets,
      bookedAt: new Date(params.now.getTime()),
      status: 'confirmed',
      cancelledAt: null,
    };
    this.bookings.push(booking);

    return {
      ...booking,
      event: {
        id: event.id,
        code: event.code,
        name: event.name,
        venue: event.venue,
        category: event.category,
        startsAt: event.startsAt,
        ticketPriceCents: event.ticketPriceCents,
        seatsAvailable: event.seatsAvailable,
      },
    };
  }

  async addSeatsAtomic(eventId: string, seats: number): Promise<EventEntity> {
    const event = await this.eventRepo.findById(eventId);
    if (!event) {
      throw new NotFoundError('Event not found');
    }
    event.seatsAvailable += seats;
    event.totalSeats += seats;
    return { ...event };
  }

  async findByUserId(userId: string): Promise<BookingWithEvent[]> {
    return this.bookings
      .filter((b) => b.userId === userId)
      .sort((a, b) => b.bookedAt.getTime() - a.bookedAt.getTime())
      .map((b) => {
        const event = this.eventRepo.events.find((e) => e.id === b.eventId)!;
        return {
          ...b,
          event: {
            id: event.id,
            code: event.code,
            name: event.name,
            venue: event.venue,
            category: event.category,
            startsAt: event.startsAt,
            ticketPriceCents: event.ticketPriceCents,
            seatsAvailable: event.seatsAvailable,
          },
        };
      });
  }

  async cancelBookingAtomic(params: {
    bookingId: string;
    userId: string;
    now: Date;
  }): Promise<BookingWithEvent> {
    const booking = this.bookings.find((b) => b.id === params.bookingId);
    if (!booking) {
      throw new NotFoundError('Booking not found');
    }
    if (booking.userId !== params.userId) {
      throw new ForbiddenError('You can only cancel your own bookings');
    }
    if (booking.status !== 'confirmed') {
      throw new ConflictError('Booking is already cancelled');
    }
    const event = this.eventRepo.events.find((e) => e.id === booking.eventId);
    if (!event) {
      throw new NotFoundError('Event not found');
    }
    if (event.startsAt.getTime() <= params.now.getTime()) {
      throw new ConflictError('Cannot cancel booking after event has started');
    }

    booking.status = 'cancelled';
    booking.cancelledAt = new Date(params.now.getTime());
    event.seatsAvailable += booking.tickets;

    return {
      ...booking,
      event: {
        id: event.id,
        code: event.code,
        name: event.name,
        venue: event.venue,
        category: event.category,
        startsAt: event.startsAt,
        ticketPriceCents: event.ticketPriceCents,
        seatsAvailable: event.seatsAvailable,
      },
    };
  }
}

export class FakePasswordHasher implements PasswordHasher {
  async hash(plain: string): Promise<string> {
    return `hashed:${plain}`;
  }

  async compare(plain: string, hash: string): Promise<boolean> {
    return hash === `hashed:${plain}`;
  }
}

export class FakeTokenService implements TokenService {
  sign(payload: TokenPayload): string {
    return JSON.stringify(payload);
  }

  verify(token: string): TokenPayload {
    return JSON.parse(token) as TokenPayload;
  }
}
