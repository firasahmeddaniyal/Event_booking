import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { FakeClock } from '../../src/domain/clock.js';
import { configureSqlitePragmas } from '../../src/repositories/prismaClient.js';
import { BcryptPasswordHasher } from '../../src/services/crypto.js';
import { getTestPrisma, resetDatabase } from '../helpers/testDb.js';

describe('Booking & cancellation concurrency safety', () => {
  const prisma = getTestPrisma();
  const clock = new FakeClock(new Date('2026-06-01T12:00:00.000Z'));

  beforeEach(async () => {
    clock.setNow(new Date('2026-06-01T12:00:00.000Z'));
    await configureSqlitePragmas(prisma);
    await resetDatabase();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('never oversells seats or allows negative seatsAvailable under 25 concurrent bookings', async () => {
    const app = createApp({ prisma, clock });
    const hasher = new BcryptPasswordHasher();

    await prisma.user.create({
      data: {
        name: 'Admin',
        email: 'admin@conc.dev',
        passwordHash: await hasher.hash('AdminPass123!'),
        role: 'ADMIN',
      },
    });

    const userTokens: string[] = [];
    for (let i = 0; i < 5; i += 1) {
      const email = `buyer${i}@conc.dev`;
      await prisma.user.create({
        data: {
          name: `Buyer ${i}`,
          email,
          passwordHash: await hasher.hash('UserPass123!'),
          role: 'USER',
        },
      });
      const login = await request(app)
        .post('/api/auth/login')
        .send({ email, password: 'UserPass123!' });
      userTokens.push(login.body.token as string);
    }

    const adminToken = (
      await request(app)
        .post('/api/auth/login')
        .send({ email: 'admin@conc.dev', password: 'AdminPass123!' })
    ).body.token as string;

    const eventRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: 'RACE-5',
        name: 'Intimate Acoustic Set',
        venue: 'Tiny Club',
        category: 'concert',
        startsAt: '2026-07-01T20:00:00.000Z',
        ticketPriceCents: 5000,
        seatsAvailable: 5,
      });

    const eventId = eventRes.body.event.id as string;

    // Fire 25 simultaneous 1-ticket booking requests for only 5 available seats
    const responses = await Promise.all(
      Array.from({ length: 25 }, (_, idx) => {
        const token = userTokens[idx % userTokens.length]!;
        return request(app)
          .post(`/api/events/${eventId}/book`)
          .set('Authorization', `Bearer ${token}`)
          .send({ tickets: 1 });
      }),
    );

    const successes = responses.filter((r) => r.status === 201);
    const conflicts = responses.filter((r) => r.status === 409);

    expect(successes).toHaveLength(5);
    expect(conflicts).toHaveLength(20);

    const finalEvent = await prisma.event.findUniqueOrThrow({ where: { id: eventId } });
    expect(finalEvent.seatsAvailable).toBe(0);

    const confirmedSum = await prisma.booking.aggregate({
      where: { eventId, status: 'CONFIRMED' },
      _sum: { tickets: true },
    });
    expect(confirmedSum._sum.tickets).toBe(5);
  }, 15_000);

  it('never double-restores seats under 10 concurrent cancel attempts and maintains seat conservation', async () => {
    const app = createApp({ prisma, clock });
    const hasher = new BcryptPasswordHasher();

    await prisma.user.create({
      data: {
        name: 'Admin',
        email: 'admin2@conc.dev',
        passwordHash: await hasher.hash('AdminPass123!'),
        role: 'ADMIN',
      },
    });
    await prisma.user.create({
      data: {
        name: 'Owner',
        email: 'owner2@conc.dev',
        passwordHash: await hasher.hash('UserPass123!'),
        role: 'USER',
      },
    });

    const adminToken = (
      await request(app)
        .post('/api/auth/login')
        .send({ email: 'admin2@conc.dev', password: 'AdminPass123!' })
    ).body.token as string;
    const ownerToken = (
      await request(app)
        .post('/api/auth/login')
        .send({ email: 'owner2@conc.dev', password: 'UserPass123!' })
    ).body.token as string;

    const eventRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: 'CANCEL-RACE',
        name: 'Race Cancel Show',
        venue: 'Arena',
        category: 'sports',
        startsAt: '2026-07-10T18:00:00.000Z',
        ticketPriceCents: 4000,
        seatsAvailable: 10,
      });

    const eventId = eventRes.body.event.id as string;

    const bookingRes = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ tickets: 4 });
    const bookingId = bookingRes.body.booking.id as string;

    // Fire 10 parallel cancellations on the exact same booking
    const cancelResponses = await Promise.all(
      Array.from({ length: 10 }, () =>
        request(app)
          .post(`/api/bookings/${bookingId}/cancel`)
          .set('Authorization', `Bearer ${ownerToken}`),
      ),
    );

    expect(cancelResponses.filter((r) => r.status === 200)).toHaveLength(1);
    expect(cancelResponses.filter((r) => r.status === 409)).toHaveLength(9);

    const finalEvent = await prisma.event.findUniqueOrThrow({ where: { id: eventId } });
    expect(finalEvent.seatsAvailable).toBe(10);
  }, 15_000);
});
