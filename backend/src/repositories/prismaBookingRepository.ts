import { Prisma, type PrismaClient } from '@prisma/client';
import { ConflictError, NotFoundError } from '../domain/errors.js';
import type { BookingRepository } from '../domain/ports.js';
import type { BookingWithEvent, EventEntity } from '../domain/types.js';
import { mapBookingWithEvent, mapEvent } from './mappers.js';
import { withSqliteRetry } from './prismaClient.js';

/**
 * Prisma/SQLite booking persistence using conditional updates to prevent overselling.
 */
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
