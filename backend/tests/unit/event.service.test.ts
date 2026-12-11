import { describe, expect, it } from 'vitest';
import { FakeClock } from '../../src/domain/clock.js';
import { ConflictError, NotFoundError, ValidationError } from '../../src/domain/errors.js';
import { EventService } from '../../src/services/eventService.js';
import { FakeEventRepository } from '../helpers/fakes.js';

function makeEventService(nowIso = '2026-06-01T12:00:00.000Z') {
  const clock = new FakeClock(new Date(nowIso));
  const eventRepo = new FakeEventRepository();
  const service = new EventService(eventRepo, clock);
  return { service, eventRepo, clock };
}

describe('EventService CRUD (unit)', () => {
  it('creates an event with normalized uppercase trimmed code and sets totalSeats = seatsAvailable', async () => {
    const { service } = makeEventService();

    const created = await service.createEvent({
      code: '  jazz-2026  ',
      name: '  Midnight Jazz  ',
      venue: '  Blue Note Hall  ',
      category: 'concert',
      startsAt: new Date('2026-07-01T20:00:00.000Z'),
      ticketPriceCents: 4500,
      seatsAvailable: 120,
    });

    expect(created.code).toBe('JAZZ-2026');
    expect(created.name).toBe('Midnight Jazz');
    expect(created.venue).toBe('Blue Note Hall');
    expect(created.totalSeats).toBe(120);
    expect(created.seatsAvailable).toBe(120);
  });

  it('rejects duplicate normalized event codes on create (e.g. abc vs ABC)', async () => {
    const { service } = makeEventService();

    await service.createEvent({
      code: 'abc',
      name: 'Event One',
      venue: 'Venue A',
      category: 'concert',
      startsAt: new Date('2026-07-01T20:00:00.000Z'),
      ticketPriceCents: 1000,
      seatsAvailable: 50,
    });

    await expect(
      service.createEvent({
        code: '  ABC ',
        name: 'Event Two',
        venue: 'Venue B',
        category: 'conference',
        startsAt: new Date('2026-08-01T20:00:00.000Z'),
        ticketPriceCents: 2000,
        seatsAvailable: 50,
      }),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it('rejects creating an event in the past using injected Clock', async () => {
    const { service } = makeEventService('2026-06-01T12:00:00.000Z');

    await expect(
      service.createEvent({
        code: 'PAST-1',
        name: 'Past Show',
        venue: 'Old Hall',
        category: 'theatre',
        startsAt: new Date('2026-06-01T11:59:59.000Z'),
        ticketPriceCents: 2500,
        seatsAvailable: 40,
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(
      service.createEvent({
        code: 'NOW-1',
        name: 'Right Now Show',
        venue: 'Hall',
        category: 'theatre',
        startsAt: new Date('2026-06-01T12:00:00.000Z'),
        ticketPriceCents: 2500,
        seatsAvailable: 40,
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('rejects duplicate code on update, but allows keeping own code', async () => {
    const { service } = makeEventService();

    const first = await service.createEvent({
      code: 'EVT-1',
      name: 'First',
      venue: 'Venue 1',
      category: 'sports',
      startsAt: new Date('2026-07-10T18:00:00.000Z'),
      ticketPriceCents: 3000,
      seatsAvailable: 100,
    });
    await service.createEvent({
      code: 'EVT-2',
      name: 'Second',
      venue: 'Venue 2',
      category: 'sports',
      startsAt: new Date('2026-07-11T18:00:00.000Z'),
      ticketPriceCents: 3000,
      seatsAvailable: 100,
    });

    await expect(service.updateEvent(first.id, { code: ' evt-2 ' })).rejects.toBeInstanceOf(
      ConflictError,
    );

    const updatedSame = await service.updateEvent(first.id, {
      code: 'evt-1',
      name: 'First Renamed',
    });
    expect(updatedSame.name).toBe('First Renamed');
    expect(updatedSame.code).toBe('EVT-1');
  });

  it('prevents lowering totalSeats below already sold seats on update', async () => {
    const { service, eventRepo } = makeEventService();

    const event = await service.createEvent({
      code: 'CAP-1',
      name: 'Capacity Test',
      venue: 'Arena',
      category: 'conference',
      startsAt: new Date('2026-07-15T09:00:00.000Z'),
      ticketPriceCents: 5000,
      seatsAvailable: 100,
    });

    // Simulate 30 confirmed seats sold
    eventRepo.setSoldSeatsForTest(event.id, 30);

    await expect(service.updateEvent(event.id, { totalSeats: 29 })).rejects.toBeInstanceOf(
      ConflictError,
    );

    const validUpdate = await service.updateEvent(event.id, { totalSeats: 80 });
    expect(validUpdate.totalSeats).toBe(80);
    expect(validUpdate.seatsAvailable).toBe(50);
  });

  it('rejects deleting an event when confirmed bookings exist and succeeds when none exist', async () => {
    const { service, eventRepo } = makeEventService();

    const event = await service.createEvent({
      code: 'DEL-1',
      name: 'Deletable Event',
      venue: 'Studio',
      category: 'theatre',
      startsAt: new Date('2026-07-20T19:00:00.000Z'),
      ticketPriceCents: 2000,
      seatsAvailable: 50,
    });

    eventRepo.setConfirmedBookingCountForTest(event.id, 2);
    await expect(service.deleteEvent(event.id)).rejects.toBeInstanceOf(ConflictError);

    eventRepo.setConfirmedBookingCountForTest(event.id, 0);
    await service.deleteEvent(event.id);
    await expect(service.deleteEvent(event.id)).rejects.toBeInstanceOf(NotFoundError);
  });

  it('lists and searches upcoming events sorted by date and rejects inverted ranges', async () => {
    const { service, clock } = makeEventService('2026-06-01T12:00:00.000Z');

    await service.createEvent({
      code: 'LATER',
      name: 'Later Show',
      venue: 'Grand Hall',
      category: 'concert',
      startsAt: new Date('2026-06-20T18:00:00.000Z'),
      ticketPriceCents: 6000,
      seatsAvailable: 100,
    });
    await service.createEvent({
      code: 'SOONER',
      name: 'Sooner Show',
      venue: 'Small Club',
      category: 'concert',
      startsAt: new Date('2026-06-05T18:00:00.000Z'),
      ticketPriceCents: 3000,
      seatsAvailable: 40,
    });

    // Advance clock past SOONER so only LATER remains upcoming
    clock.setNow(new Date('2026-06-06T00:00:00.000Z'));

    const listed = await service.listUpcoming({ page: 1, limit: 10 });
    expect(listed.items.map((e) => e.code)).toEqual(['LATER']);

    await expect(
      service.searchUpcoming({ page: 1, limit: 10, priceMin: 5000, priceMax: 1000 }),
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(
      service.searchUpcoming({
        page: 1,
        limit: 10,
        dateFrom: new Date('2026-07-01T00:00:00.000Z'),
        dateTo: new Date('2026-06-01T00:00:00.000Z'),
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });
});
