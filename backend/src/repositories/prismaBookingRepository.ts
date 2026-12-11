import { Prisma, type PrismaClient } from '@prisma/client';
import { ConflictError, ForbiddenError, NotFoundError } from '../domain/errors.js';
import type { BookingRepository } from '../domain/ports.js';
import type { BookingWithEvent, EventEntity } from '../domain/types.js';
import { mapBookingWithEvent, mapEvent } from './mappers.js';
import { withSqliteRetry } from './prismaClient.js';

const TX_OPTIONS = { maxWait: 15_000, timeout: 15_000 } as const;

/**
 * Prisma/SQLite booking persistence using conditional updates to prevent overselling
 * and double-cancellations under concurrent load.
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
          throw await this.classifyBookFailure(tx, params.eventId, params.now);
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
      }, TX_OPTIONS),
    );
  }

  async cancelBookingAtomic(params: {
    bookingId: string;
    userId: string;
    now: Date;
  }): Promise<BookingWithEvent> {
    return withSqliteRetry(() =>
      this.prisma.$transaction(async (tx) => {
        // Atomic conditional status transition prevents double-cancellation and double seat restoration.
        const updated = await tx.booking.updateMany({
          where: {
            id: params.bookingId,
            userId: params.userId,
            status: 'CONFIRMED',
          },
          data: {
            status: 'CANCELLED',
            cancelledAt: params.now,
          },
        });

        if (updated.count === 0) {
          throw await this.classifyCancelFailure(tx, params.bookingId, params.userId);
        }

        const booking = await tx.booking.findUniqueOrThrow({
          where: { id: params.bookingId },
          include: { event: true },
        });

        if (booking.event.startsAt.getTime() <= params.now.getTime()) {
          // Throwing inside $transaction rolls back the status update cleanly.
          throw new ConflictError('Cannot cancel booking after event has started');
        }

        const updatedEvent = await tx.event.update({
          where: { id: booking.eventId },
          data: { seatsAvailable: { increment: booking.tickets } },
        });

        return mapBookingWithEvent({ ...booking, event: updatedEvent });
      }, TX_OPTIONS),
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

  private async classifyBookFailure(
    tx: Prisma.TransactionClient,
    eventId: string,
    now: Date,
  ): Promise<Error> {
    const event = await tx.event.findUnique({ where: { id: eventId } });
    if (!event) {
      return new NotFoundError('Event not found');
    }
    if (event.startsAt.getTime() <= now.getTime()) {
      return new ConflictError('Cannot book tickets for an event that has already started');
    }
    return new ConflictError(
      event.seatsAvailable === 0
        ? 'Event is sold out'
        : `Only ${event.seatsAvailable} seats available`,
    );
  }

  private async classifyCancelFailure(
    tx: Prisma.TransactionClient,
    bookingId: string,
    userId: string,
  ): Promise<Error> {
    const existing = await tx.booking.findUnique({ where: { id: bookingId } });
    if (!existing) {
      return new NotFoundError('Booking not found');
    }
    if (existing.userId !== userId) {
      return new ForbiddenError('You can only cancel your own bookings');
    }
    return new ConflictError('Booking is already cancelled');
  }
}
