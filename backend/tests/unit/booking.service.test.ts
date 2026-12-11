import { describe, expect, it } from 'vitest';
import { FakeClock } from '../../src/domain/clock.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../src/domain/errors.js';
import { BookingService } from '../../src/services/bookingService.js';
import { FakeBookingRepository, FakeEventRepository } from '../helpers/fakes.js';

function makeBookingSetup(nowIso = '2026-06-01T12:00:00.000Z') {
  const clock = new FakeClock(new Date(nowIso));
  const eventRepo = new FakeEventRepository();
  const bookingRepo = new FakeBookingRepository(eventRepo);
  const service = new BookingService(bookingRepo, clock);
  return { service, eventRepo, bookingRepo, clock };
}

describe('BookingService (unit)', () => {
  it('books tickets, snapshots totalPriceCents, decrements seats, and records Clock timestamp', async () => {
    const { service, eventRepo } = makeBookingSetup('2026-06-01T12:00:00.000Z');
    const event = await eventRepo.create({
      code: 'SNAP-1',
      name: 'Price Snapshot Show',
      venue: 'Symphony Hall',
      category: 'concert',
      startsAt: new Date('2026-07-01T20:00:00.000Z'),
      ticketPriceCents: 4500,
      seatsAvailable: 10,
    });

    const booking = await service.bookTickets({
      userId: 'user-1',
      eventId: event.id,
      tickets: 3,
    });

    expect(booking.tickets).toBe(3);
    expect(booking.totalPriceCents).toBe(13500);
    expect(booking.status).toBe('confirmed');
    expect(booking.cancelledAt).toBeNull();
    expect(booking.bookedAt.toISOString()).toBe('2026-06-01T12:00:00.000Z');
    expect((await eventRepo.findById(event.id))?.seatsAvailable).toBe(7);

    // Changing event price later must NOT mutate snapshotted booking totalPriceCents
    await eventRepo.update(event.id, { ticketPriceCents: 9999 });
    const myBookings = await service.getMyBookings('user-1');
    expect(myBookings[0]?.totalPriceCents).toBe(13500);
  });

  it('rejects invalid ticket counts without mutating seatsAvailable', async () => {
    const { service, eventRepo } = makeBookingSetup();
    const event = await eventRepo.create({
      code: 'VAL-1',
      name: 'Validation Show',
      venue: 'Main Hall',
      category: 'theatre',
      startsAt: new Date('2026-07-01T20:00:00.000Z'),
      ticketPriceCents: 3000,
      seatsAvailable: 5,
    });

    for (const badCount of [0, -2, 1.5, Number.NaN]) {
      await expect(
        service.bookTickets({ userId: 'user-1', eventId: event.id, tickets: badCount }),
      ).rejects.toBeInstanceOf(ValidationError);
    }

    await expect(
      service.bookTickets({ userId: 'user-1', eventId: event.id, tickets: 6 }),
    ).rejects.toBeInstanceOf(ConflictError);

    expect((await eventRepo.findById(event.id))?.seatsAvailable).toBe(5);
  });

  it('rejects booking when event start time has passed using injected Clock', async () => {
    const { service, eventRepo, clock } = makeBookingSetup('2026-06-01T12:00:00.000Z');
    const event = await eventRepo.create({
      code: 'CLK-1',
      name: 'Timed Show',
      venue: 'Club',
      category: 'concert',
      startsAt: new Date('2026-06-01T13:00:00.000Z'),
      ticketPriceCents: 2000,
      seatsAvailable: 10,
    });

    clock.setNow(new Date('2026-06-01T13:00:00.000Z'));

    await expect(
      service.bookTickets({ userId: 'user-1', eventId: event.id, tickets: 1 }),
    ).rejects.toBeInstanceOf(ConflictError);
    expect((await eventRepo.findById(event.id))?.seatsAvailable).toBe(10);
  });

  it('adds positive integer seats atomically and rejects invalid counts or missing events', async () => {
    const { service, eventRepo } = makeBookingSetup();
    const event = await eventRepo.create({
      code: 'SEAT-1',
      name: 'Expansion Show',
      venue: 'Arena',
      category: 'sports',
      startsAt: new Date('2026-07-10T18:00:00.000Z'),
      ticketPriceCents: 5000,
      seatsAvailable: 20,
    });

    const updated = await service.addSeats(event.id, 15);
    expect(updated.seatsAvailable).toBe(35);
    expect(updated.totalSeats).toBe(35);

    await expect(service.addSeats(event.id, 0)).rejects.toBeInstanceOf(ValidationError);
    await expect(service.addSeats(event.id, -5)).rejects.toBeInstanceOf(ValidationError);
    await expect(service.addSeats(event.id, 2.5)).rejects.toBeInstanceOf(ValidationError);
    await expect(service.addSeats('missing-id', 5)).rejects.toBeInstanceOf(NotFoundError);
  });

  it('cancels owner booking before start, restores seats, and rejects non-owner, double-cancel, or past cancel', async () => {
    const { service, eventRepo, clock } = makeBookingSetup('2026-06-01T12:00:00.000Z');
    const event = await eventRepo.create({
      code: 'CAN-1',
      name: 'Cancellable Gala',
      venue: 'Opera',
      category: 'concert',
      startsAt: new Date('2026-06-05T19:00:00.000Z'),
      ticketPriceCents: 4000,
      seatsAvailable: 10,
    });

    const booking1 = await service.bookTickets({
      userId: 'owner-1',
      eventId: event.id,
      tickets: 4,
    });
    expect((await eventRepo.findById(event.id))?.seatsAvailable).toBe(6);

    await expect(service.cancelBooking('other-user', booking1.id)).rejects.toBeInstanceOf(
      ForbiddenError,
    );

    const cancelled = await service.cancelBooking('owner-1', booking1.id);
    expect(cancelled.status).toBe('cancelled');
    expect(cancelled.cancelledAt?.toISOString()).toBe('2026-06-01T12:00:00.000Z');
    expect((await eventRepo.findById(event.id))?.seatsAvailable).toBe(10);

    await expect(service.cancelBooking('owner-1', booking1.id)).rejects.toBeInstanceOf(
      ConflictError,
    );

    const booking2 = await service.bookTickets({
      userId: 'owner-1',
      eventId: event.id,
      tickets: 2,
    });
    clock.setNow(new Date('2026-06-05T19:00:00.000Z'));

    await expect(service.cancelBooking('owner-1', booking2.id)).rejects.toBeInstanceOf(
      ConflictError,
    );
    expect((await eventRepo.findById(event.id))?.seatsAvailable).toBe(8);
  });
});
