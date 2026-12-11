import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { FakeClock } from '../../src/domain/clock.js';
import { BcryptPasswordHasher } from '../../src/services/crypto.js';
import { getTestPrisma, resetDatabase } from '../helpers/testDb.js';

describe('Booking cancellation route (integration)', () => {
  const prisma = getTestPrisma();
  const clock = new FakeClock(new Date('2026-06-01T12:00:00.000Z'));

  async function setupScenario() {
    const app = createApp({ prisma, clock });
    const hasher = new BcryptPasswordHasher();

    await prisma.user.create({
      data: {
        name: 'Admin',
        email: 'admin@test.dev',
        passwordHash: await hasher.hash('AdminPass123!'),
        role: 'ADMIN',
      },
    });
    await prisma.user.create({
      data: {
        name: 'Owner',
        email: 'owner@test.dev',
        passwordHash: await hasher.hash('UserPass123!'),
        role: 'USER',
      },
    });
    await prisma.user.create({
      data: {
        name: 'Stranger',
        email: 'stranger@test.dev',
        passwordHash: await hasher.hash('UserPass123!'),
        role: 'USER',
      },
    });

    const adminToken = (
      await request(app)
        .post('/api/auth/login')
        .send({ email: 'admin@test.dev', password: 'AdminPass123!' })
    ).body.token as string;
    const ownerToken = (
      await request(app)
        .post('/api/auth/login')
        .send({ email: 'owner@test.dev', password: 'UserPass123!' })
    ).body.token as string;
    const strangerToken = (
      await request(app)
        .post('/api/auth/login')
        .send({ email: 'stranger@test.dev', password: 'UserPass123!' })
    ).body.token as string;

    const eventRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: 'CANCEL-1',
        name: 'Symphony Gala',
        venue: 'Grand Hall',
        category: 'concert',
        startsAt: '2026-06-10T20:00:00.000Z',
        ticketPriceCents: 6000,
        seatsAvailable: 10,
      });

    const eventId = eventRes.body.event.id as string;

    const bookRes = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ tickets: 4 });

    return {
      app,
      ownerToken,
      strangerToken,
      eventId,
      bookingId: bookRes.body.booking.id as string,
    };
  }

  beforeEach(async () => {
    clock.setNow(new Date('2026-06-01T12:00:00.000Z'));
    await resetDatabase();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('allows owner to cancel before event starts, restores seats, and blocks double-cancel', async () => {
    const { app, ownerToken, eventId, bookingId } = await setupScenario();

    expect((await request(app).post(`/api/bookings/${bookingId}/cancel`)).status).toBe(401);

    const cancelRes = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.booking).toMatchObject({
      id: bookingId,
      status: 'cancelled',
    });
    expect(cancelRes.body.booking.cancelledAt).toBeTruthy();

    const event = await prisma.event.findUniqueOrThrow({ where: { id: eventId } });
    expect(event.seatsAvailable).toBe(10);

    const doubleCancel = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(doubleCancel.status).toBe(409);

    const eventAfter = await prisma.event.findUniqueOrThrow({ where: { id: eventId } });
    expect(eventAfter.seatsAvailable).toBe(10);
  });

  it('returns 403 for non-owner, 404 for unknown booking, and 409 after event start time', async () => {
    const { app, ownerToken, strangerToken, eventId, bookingId } = await setupScenario();

    const forbidden = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${strangerToken}`);
    expect(forbidden.status).toBe(403);

    const notFound = await request(app)
      .post('/api/bookings/00000000-0000-0000-0000-000000000000/cancel')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(notFound.status).toBe(404);

    clock.setNow(new Date('2026-06-10T20:00:00.000Z'));
    const tooLate = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(tooLate.status).toBe(409);

    const event = await prisma.event.findUniqueOrThrow({ where: { id: eventId } });
    expect(event.seatsAvailable).toBe(6);
  });
});
