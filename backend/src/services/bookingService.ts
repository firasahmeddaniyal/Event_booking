import type { Clock } from '../domain/clock.js';
import { ValidationError } from '../domain/errors.js';
import type { BookingRepository } from '../domain/ports.js';
import type { BookingWithEvent, EventEntity } from '../domain/types.js';

export interface BookTicketsInput {
  userId: string;
  eventId: string;
  tickets: number;
}

/**
 * Coordinates ticket reservations, seat capacity expansions, and user booking history.
 */
export class BookingService {
  constructor(
    private readonly bookingRepo: BookingRepository,
    private readonly clock: Clock,
  ) {}

  async bookTickets(input: BookTicketsInput): Promise<BookingWithEvent> {
    if (!Number.isInteger(input.tickets) || input.tickets < 1) {
      throw new ValidationError('Ticket count must be a whole number of at least 1');
    }

    return this.bookingRepo.bookTicketsAtomic({
      userId: input.userId,
      eventId: input.eventId,
      tickets: input.tickets,
      now: this.clock.now(),
    });
  }

  async cancelBooking(userId: string, bookingId: string): Promise<BookingWithEvent> {
    return this.bookingRepo.cancelBookingAtomic({
      bookingId,
      userId,
      now: this.clock.now(),
    });
  }

  async addSeats(eventId: string, seats: number): Promise<EventEntity> {
    if (!Number.isInteger(seats) || seats < 1) {
      throw new ValidationError('Added seats must be a positive whole number');
    }
    return this.bookingRepo.addSeatsAtomic(eventId, seats);
  }

  async getMyBookings(userId: string): Promise<BookingWithEvent[]> {
    return this.bookingRepo.findByUserId(userId);
  }
}
