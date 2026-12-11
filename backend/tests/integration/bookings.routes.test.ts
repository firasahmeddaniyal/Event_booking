import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { FakeClock } from '../../src/domain/clock.js';
import { BcryptPasswordHasher } from '../../src/services/crypto.js';
import { getTestPrisma, resetDatabase } from '../helpers/testDb.js';

describe('Bookings, add-seats & my-bookings routes (integration)', () => {
  const prisma = getTestPrisma();
  const clock = new FakeClock(new Date('2026-06-01T12:00:00.000Z'));

  async function setupActorsAndEvent() {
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
    const user = await prisma.user.create({
      data: {
        name: 'Buyer',
        email: 'buyer@test.dev',
        passwordHash: await hasher.hash('UserPass123!'),
        role: 'USER',
      },
    });
    await prisma.user.create({
      data: {
        name: 'Other Buyer',
        email: 'other@test.dev',
        passwordHash: await hasher.hash('UserPass123!'),
        role: 'USER',
      },
    });

    const adminToken = (
      await request(app)
        .post('/api/auth/login')
        .send({ email: 'admin@test.dev', password: 'AdminPass123!' })
    ).body.token as string;
    const userToken = (
      await request(app)
        .post('/api/auth/login')
        .send({ email: 'buyer@test.dev', password: 'UserPass123!' })
    ).body.token as string;
    const otherToken = (
      await request(app)
        .post('/api/auth/login')
        .send({ email: 'other@test.dev', password: 'UserPass123!' })
    ).body.token as string;

    const eventRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: 'LIVE-1',
        name: 'Live Gala',
        venue: 'Opera House',
        category: 'concert',
        startsAt: '2026-07-01T20:00:00.000Z',
        ticketPriceCents: 7500,
        seatsAvailable: 10,
      });

    return {
      app,
      adminToken,
      userToken,
      otherToken,
      userId: user.id,
      eventId: eventRes.body.event.id as string,
    };
  }

  beforeEach(async () => {
    clock.setNow(new Date('2026-06-01T12:00:00.000Z'));
    await resetDatabase();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('POST /api/events/:id/book creates confirmed booking with snapshotted price and decrements seats', async () => {
    const { app, adminToken, userToken, userId, eventId } = await setupActorsAndEvent();

    const bookRes = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 3 });

    expect(bookRes.status).toBe(201);
    expect(bookRes.body.booking).toMatchObject({
      userId,
      eventId,
      tickets: 3,
      totalPriceCents: 22500,
      status: 'confirmed',
      cancelledAt: null,
    });

    // Update ticket price afterwards and assert snapshot stayed 22500
    await request(app)
      .put(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ticketPriceCents: 10000 });

    const myRes = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${userToken}`);

    expect(myRes.status).toBe(200);
    expect(myRes.body.bookings).toHaveLength(1);
    expect(myRes.body.bookings[0].totalPriceCents).toBe(22500);

    const updatedEvent = await prisma.event.findUniqueOrThrow({ where: { id: eventId } });
    expect(updatedEvent.seatsAvailable).toBe(7);
  });

  it('POST /api/events/:id/book rejects invalid ticket payloads and leaves seats unchanged', async () => {
    const { app, userToken, eventId } = await setupActorsAndEvent();

    expect(
      (await request(app).post(`/api/events/${eventId}/book`).send({ tickets: 1 })).status,
    ).toBe(401);

    for (const invalidBody of [
      {},
      { tickets: 0 },
      { tickets: -1 },
      { tickets: 1.5 },
      { tickets: '2' },
    ]) {
      const bad = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send(invalidBody);
      expect(bad.status).toBe(400);
    }

    const tooMany = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 11 });
    expect(tooMany.status).toBe(409);

    const missingEvent = await request(app)
      .post('/api/events/00000000-0000-0000-0000-000000000000/book')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 1 });
    expect(missingEvent.status).toBe(404);

    // Past event check via injected clock
    clock.setNow(new Date('2026-07-01T20:05:00.000Z'));
    const pastBook = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 1 });
    expect(pastBook.status).toBe(409);

    const unchanged = await prisma.event.findUniqueOrThrow({ where: { id: eventId } });
    expect(unchanged.seatsAvailable).toBe(10);
  });

  it('POST /api/events/:id/add-seats is ADMIN only, validates positive integer, and increments atomically', async () => {
    const { app, adminToken, userToken, eventId } = await setupActorsAndEvent();

    const forbidden = await request(app)
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ seats: 5 });
    expect(forbidden.status).toBe(403);

    const badSeats = await request(app)
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats: 0 });
    expect(badSeats.status).toBe(400);

    const added = await request(app)
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats: 12 });
    expect(added.status).toBe(200);
    expect(added.body.event).toMatchObject({
      seatsAvailable: 22,
      totalSeats: 22,
    });

    const missing = await request(app)
      .post('/api/events/00000000-0000-0000-0000-000000000000/add-seats')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats: 5 });
    expect(missing.status).toBe(404);
  });

  it('GET /api/bookings/me returns only bookings belonging to the authenticated user', async () => {
    const { app, userToken, otherToken, eventId } = await setupActorsAndEvent();

    await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 2 });

    const otherMe = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${otherToken}`);
    expect(otherMe.status).toBe(200);
    expect(otherMe.body.bookings).toEqual([]);
  });
});
