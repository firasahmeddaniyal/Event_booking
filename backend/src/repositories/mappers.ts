import type { Booking as PrismaBooking, Event as PrismaEvent } from '@prisma/client';
import type {
  BookingStatus,
  BookingWithEvent,
  EventCategory,
  EventEntity,
} from '../domain/types.js';

export function mapEvent(record: PrismaEvent): EventEntity {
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

export function mapBookingWithEvent(
  record: PrismaBooking & { event: PrismaEvent },
): BookingWithEvent {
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
