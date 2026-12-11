import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { FakeClock } from '../../src/domain/clock.js';
import { BcryptPasswordHasher } from '../../src/services/crypto.js';
import { getTestPrisma, resetDatabase } from '../helpers/testDb.js';

describe('Events CRUD routes (integration)', () => {
  const prisma = getTestPrisma();
  const clock = new FakeClock(new Date('2026-06-01T12:00:00.000Z'));

  async function createAuthTokens() {
    const app = createApp({ prisma, clock });
    const hasher = new BcryptPasswordHasher();

    await prisma.user.create({
      data: {
        name: 'Admin User',
        email: 'admin@test.dev',
        passwordHash: await hasher.hash('AdminPass123!'),
        role: 'ADMIN',
      },
    });
    await prisma.user.create({
      data: {
        name: 'Regular User',
        email: 'user@test.dev',
        passwordHash: await hasher.hash('UserPass123!'),
        role: 'USER',
      },
    });

    const adminLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@test.dev', password: 'AdminPass123!' });
    const userLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'user@test.dev', password: 'UserPass123!' });

    return {
      app,
      adminToken: adminLogin.body.token as string,
      userToken: userLogin.body.token as string,
    };
  }

  beforeEach(async () => {
    clock.setNow(new Date('2026-06-01T12:00:00.000Z'));
    await resetDatabase();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('requires JWT and ADMIN role for POST, PUT, DELETE /api/events', async () => {
    const { app, userToken } = await createAuthTokens();

    const payload = {
      code: 'KEYNOTE-26',
      name: 'Annual Keynote',
      venue: 'Moscone West',
      category: 'conference',
      startsAt: '2026-08-15T17:00:00.000Z',
      ticketPriceCents: 19900,
      seatsAvailable: 250,
    };

    expect((await request(app).post('/api/events').send(payload)).status).toBe(401);
    expect(
      (
        await request(app)
          .post('/api/events')
          .set('Authorization', `Bearer ${userToken}`)
          .send(payload)
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .put('/api/events/00000000-0000-0000-0000-000000000000')
          .set('Authorization', `Bearer ${userToken}`)
          .send({ name: 'Nope' })
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .delete('/api/events/00000000-0000-0000-0000-000000000000')
          .set('Authorization', `Bearer ${userToken}`)
      ).status,
    ).toBe(403);
  });

  it('POST /api/events creates an event, enforces normalized unique code at DB level, and validates fields', async () => {
    const { app, adminToken } = await createAuthTokens();

    const createRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: '  sym-26 ',
        name: 'Symphony Night',
        venue: 'Davies Hall',
        category: 'concert',
        startsAt: '2026-07-01T19:30:00.000Z',
        ticketPriceCents: 8500,
        seatsAvailable: 150,
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.event).toMatchObject({
      code: 'SYM-26',
      name: 'Symphony Night',
      venue: 'Davies Hall',
      category: 'concert',
      ticketPriceCents: 8500,
      totalSeats: 150,
      seatsAvailable: 150,
    });

    const dupRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: 'sym-26',
        name: 'Another Show',
        venue: 'Hall B',
        category: 'concert',
        startsAt: '2026-07-05T19:30:00.000Z',
        ticketPriceCents: 5000,
        seatsAvailable: 80,
      });

    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('CONFLICT');

    const floatPrice = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: 'FLT-1',
        name: 'Bad Price',
        venue: 'Hall',
        category: 'concert',
        startsAt: '2026-07-05T19:30:00.000Z',
        ticketPriceCents: 19.99,
        seatsAvailable: 10,
      });
    expect(floatPrice.status).toBe(400);

    const pastDate = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: 'OLD-1',
        name: 'Past Event',
        venue: 'Hall',
        category: 'concert',
        startsAt: '2026-05-01T19:30:00.000Z',
        ticketPriceCents: 1000,
        seatsAvailable: 10,
      });
    expect(pastDate.status).toBe(400);
  });

  it('PUT /api/events/:id checks code uniqueness, capacity floor below sold seats, and 404', async () => {
    const { app, adminToken } = await createAuthTokens();

    const first = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: 'CUP-1',
        name: 'City Derby',
        venue: 'Stadium',
        category: 'sports',
        startsAt: '2026-08-01T18:00:00.000Z',
        ticketPriceCents: 6000,
        seatsAvailable: 50,
      });

    await request(app).post('/api/events').set('Authorization', `Bearer ${adminToken}`).send({
      code: 'CUP-2',
      name: 'Finals',
      venue: 'Stadium',
      category: 'sports',
      startsAt: '2026-08-10T18:00:00.000Z',
      ticketPriceCents: 9000,
      seatsAvailable: 50,
    });

    const id = first.body.event.id as string;

    const dupUpdate = await request(app)
      .put(`/api/events/${id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ code: ' cup-2 ' });
    expect(dupUpdate.status).toBe(409);

    const user = await prisma.user.findUniqueOrThrow({ where: { email: 'user@test.dev' } });
    await prisma.$transaction([
      prisma.booking.create({
        data: {
          userId: user.id,
          eventId: id,
          tickets: 10,
          totalPriceCents: 60000,
          status: 'CONFIRMED',
        },
      }),
      prisma.event.update({
        where: { id },
        data: { seatsAvailable: 40 },
      }),
    ]);

    const lowerTooMuch = await request(app)
      .put(`/api/events/${id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ totalSeats: 9 });
    expect(lowerTooMuch.status).toBe(409);

    const validCap = await request(app)
      .put(`/api/events/${id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ totalSeats: 30, name: 'City Derby Final' });
    expect(validCap.status).toBe(200);
    expect(validCap.body.event).toMatchObject({
      name: 'City Derby Final',
      totalSeats: 30,
      seatsAvailable: 20,
    });

    const missing = await request(app)
      .put('/api/events/00000000-0000-0000-0000-000000000000')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Ghost' });
    expect(missing.status).toBe(404);
  });

  it('DELETE /api/events/:id blocks deletion if confirmed bookings exist, allows if only cancelled', async () => {
    const { app, adminToken } = await createAuthTokens();

    const created = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: 'THEATRE-9',
        name: 'Hamlet',
        venue: 'Globe',
        category: 'theatre',
        startsAt: '2026-09-01T19:00:00.000Z',
        ticketPriceCents: 7500,
        seatsAvailable: 40,
      });

    const id = created.body.event.id as string;
    const user = await prisma.user.findUniqueOrThrow({ where: { email: 'user@test.dev' } });

    const booking = await prisma.booking.create({
      data: {
        userId: user.id,
        eventId: id,
        tickets: 2,
        totalPriceCents: 15000,
        status: 'CONFIRMED',
      },
    });

    const blocked = await request(app)
      .delete(`/api/events/${id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe('CONFLICT');

    await prisma.booking.update({
      where: { id: booking.id },
      data: { status: 'CANCELLED', cancelledAt: new Date() },
    });

    const allowed = await request(app)
      .delete(`/api/events/${id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(allowed.status).toBe(200);

    const notFound = await request(app)
      .delete(`/api/events/${id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(notFound.status).toBe(404);
  });
});
