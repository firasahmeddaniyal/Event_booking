import {
  Prisma,
  type Booking as PrismaBooking,
  type Event as PrismaEvent,
  type PrismaClient,
} from '@prisma/client';
import { AppError, ConflictError, NotFoundError } from '../domain/errors.js';
import type { BookingRepository } from '../domain/ports.js';
import type {
  BookingStatus,
  BookingWithEvent,
  EventCategory,
  EventEntity,
} from '../domain/types.js';

function mapEvent(record: PrismaEvent): EventEntity {
  return {
    id: record.id,
    code: record.code,
    name: record.name,
    venue: record.venue,
    category: record.category as EventCategory,
    startsAt: record.startsAt,
    ticketPriceCents: record.ticketPriceCents,
    totalSeats: record.totalSeats,
    seatsAvailable: record.seatsAvailable,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

function mapBookingWithEvent(record: PrismaBooking & { event: PrismaEvent }): BookingWithEvent {
  return {
    id: record.id,
    userId: record.userId,
    eventId: record.eventId,
    tickets: record.tickets,
    totalPriceCents: record.totalPriceCents,
    bookedAt: record.bookedAt,
    status: record.status.toLowerCase() as BookingStatus,
    cancelledAt: record.cancelledAt,
    event: {
      id: record.event.id,
      code: record.event.code,
      name: record.event.name,
      venue: record.event.venue,
      category: record.event.category as EventCategory,
      startsAt: record.event.startsAt,
      ticketPriceCents: record.event.ticketPriceCents,
      seatsAvailable: record.event.seatsAvailable,
    },
  };
}

function isTransientSqliteLockError(err: unknown): boolean {
  if (err instanceof AppError) {
    return false;
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    return err.code === 'P2028' || err.code === 'P2034';
  }
  if (err instanceof Error) {
    return /SQLITE_BUSY|database is locked|transaction/i.test(err.message);
  }
  return false;
}

async function withSqliteRetry<T>(fn: () => Promise<T>, maxAttempts = 8): Promise<T> {
  let attempt = 0;
  while (true) {
    attempt += 1;
    try {
      return await fn();
    } catch (err) {
      if (!isTransientSqliteLockError(err) || attempt >= maxAttempts) {
        throw err;
      }
      const jitterMs = 5 + Math.floor(Math.random() * 20);
      await new Promise((resolve) => setTimeout(resolve, jitterMs));
    }
  }
}

export class PrismaBookingRepository implements BookingRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async bookTicketsAtomic(params: {
    userId: string;
    eventId: string;
    tickets: number;
    now: Date;
  }): Promise<BookingWithEvent> {
    return withSqliteRetry(() =>
      this.prisma.$transaction(async (tx) => {
        // Conditional write runs first so SQLite acquires a write lock immediately without read-upgrade deadlocks.
        const updated = await tx.event.updateMany({
          where: {
            id: params.eventId,
            seatsAvailable: { gte: params.tickets },
            startsAt: { gt: params.now },
          },
          data: {
            seatsAvailable: { decrement: params.tickets },
          },
        });

        if (updated.count === 0) {
          const event = await tx.event.findUnique({ where: { id: params.eventId } });
          if (!event) {
            throw new NotFoundError('Event not found');
          }
          if (event.startsAt.getTime() <= params.now.getTime()) {
            throw new ConflictError('Cannot book tickets for an event that has already started');
          }
          throw new ConflictError(
            event.seatsAvailable === 0
              ? 'Event is sold out'
              : `Only ${event.seatsAvailable} seats available`,
          );
        }

        const event = await tx.event.findUniqueOrThrow({ where: { id: params.eventId } });
        const totalPriceCents = event.ticketPriceCents * params.tickets;

        const created = await tx.booking.create({
          data: {
            userId: params.userId,
            eventId: params.eventId,
            tickets: params.tickets,
            totalPriceCents,
            bookedAt: params.now,
            status: 'CONFIRMED',
          },
          include: { event: true },
        });

        return mapBookingWithEvent(created);
      }),
    );
  }

  async addSeatsAtomic(eventId: string, seats: number): Promise<EventEntity> {
    return withSqliteRetry(async () => {
      try {
        const record = await this.prisma.event.update({
          where: { id: eventId },
          data: {
            seatsAvailable: { increment: seats },
            totalSeats: { increment: seats },
          },
        });
        return mapEvent(record);
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
          throw new NotFoundError('Event not found');
        }
        throw err;
      }
    });
  }

  async findByUserId(userId: string): Promise<BookingWithEvent[]> {
    const records = await this.prisma.booking.findMany({
      where: { userId },
      include: { event: true },
      orderBy: { bookedAt: 'desc' },
    });
    return records.map(mapBookingWithEvent);
  }
}
