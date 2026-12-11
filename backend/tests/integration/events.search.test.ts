import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { FakeClock } from '../../src/domain/clock.js';
import { BcryptPasswordHasher } from '../../src/services/crypto.js';
import { getTestPrisma, resetDatabase } from '../helpers/testDb.js';

describe('Events listing & search routes (integration)', () => {
  const prisma = getTestPrisma();
  const clock = new FakeClock(new Date('2026-06-01T12:00:00.000Z'));

  async function seedEventsAndGetUserToken() {
    const app = createApp({ prisma, clock });
    const hasher = new BcryptPasswordHasher();

    await prisma.user.create({
      data: {
        name: 'Viewer',
        email: 'viewer@test.dev',
        passwordHash: await hasher.hash('UserPass123!'),
        role: 'USER',
      },
    });

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'viewer@test.dev', password: 'UserPass123!' });
    const token = loginRes.body.token as string;

    await prisma.event.createMany({
      data: [
        {
          code: 'PAST-EVT',
          name: 'Yesterday Concert',
          venue: 'Old Arena',
          category: 'concert',
          startsAt: new Date('2026-05-31T20:00:00.000Z'),
          ticketPriceCents: 3000,
          totalSeats: 100,
          seatsAvailable: 50,
        },
        {
          code: 'CONCERT-2',
          name: 'Neon Symphony',
          venue: 'Royal Albert Hall',
          category: 'concert',
          startsAt: new Date('2026-06-20T19:00:00.000Z'),
          ticketPriceCents: 9500,
          totalSeats: 200,
          seatsAvailable: 120,
        },
        {
          code: 'CONF-1',
          name: 'TypeScript Summit',
          venue: 'Moscone Center',
          category: 'conference',
          startsAt: new Date('2026-06-10T09:00:00.000Z'),
          ticketPriceCents: 25000,
          totalSeats: 500,
          seatsAvailable: 400,
        },
        {
          code: 'CONCERT-1',
          name: 'Acoustic Sessions',
          venue: 'Blue Note Club',
          category: 'concert',
          startsAt: new Date('2026-06-05T20:00:00.000Z'),
          ticketPriceCents: 4500,
          totalSeats: 80,
          seatsAvailable: 15,
        },
        {
          code: 'SPORTS-1',
          name: 'Summer Open Finals',
          venue: 'Royal Stadium',
          category: 'sports',
          startsAt: new Date('2026-07-02T15:00:00.000Z'),
          ticketPriceCents: 12000,
          totalSeats: 1000,
          seatsAvailable: 300,
        },
      ],
    });

    return { app, token };
  }

  beforeEach(async () => {
    clock.setNow(new Date('2026-06-01T12:00:00.000Z'));
    await resetDatabase();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('GET /api/events requires auth, excludes past events, sorts ascending by startsAt, and paginates', async () => {
    const { app, token } = await seedEventsAndGetUserToken();

    const unauth = await request(app).get('/api/events');
    expect(unauth.status).toBe(401);

    const page1 = await request(app)
      .get('/api/events?page=1&limit=2')
      .set('Authorization', `Bearer ${token}`);

    expect(page1.status).toBe(200);
    expect(page1.body.events.map((e: { code: string }) => e.code)).toEqual(['CONCERT-1', 'CONF-1']);
    expect(page1.body.meta).toEqual({
      page: 1,
      limit: 2,
      total: 4,
      totalPages: 2,
    });

    const page2 = await request(app)
      .get('/api/events?page=2&limit=2')
      .set('Authorization', `Bearer ${token}`);

    expect(page2.status).toBe(200);
    expect(page2.body.events.map((e: { code: string }) => e.code)).toEqual([
      'CONCERT-2',
      'SPORTS-1',
    ]);
  });

  it('GET /api/events/search supports q (name or venue), category, date range, and price range combined', async () => {
    const { app, token } = await seedEventsAndGetUserToken();

    const byVenueQ = await request(app)
      .get('/api/events/search?q=royal')
      .set('Authorization', `Bearer ${token}`);
    expect(byVenueQ.status).toBe(200);
    expect(byVenueQ.body.events.map((e: { code: string }) => e.code)).toEqual([
      'CONCERT-2',
      'SPORTS-1',
    ]);

    const combined = await request(app)
      .get(
        '/api/events/search?q=royal&category=concert&priceMin=5000&priceMax=10000&dateFrom=2026-06-15T00:00:00.000Z&dateTo=2026-06-30T23:59:59.000Z',
      )
      .set('Authorization', `Bearer ${token}`);
    expect(combined.status).toBe(200);
    expect(combined.body.events.map((e: { code: string }) => e.code)).toEqual(['CONCERT-2']);
    expect(combined.body.meta.total).toBe(1);
  });

  it('GET /api/events/search rejects invalid filters with 400', async () => {
    const { app, token } = await seedEventsAndGetUserToken();

    const badRange = await request(app)
      .get('/api/events/search?priceMin=10000&priceMax=5000')
      .set('Authorization', `Bearer ${token}`);
    expect(badRange.status).toBe(400);

    const badDateRange = await request(app)
      .get('/api/events/search?dateFrom=2026-08-01T00:00:00.000Z&dateTo=2026-07-01T00:00:00.000Z')
      .set('Authorization', `Bearer ${token}`);
    expect(badDateRange.status).toBe(400);

    const badCategory = await request(app)
      .get('/api/events/search?category=opera')
      .set('Authorization', `Bearer ${token}`);
    expect(badCategory.status).toBe(400);
  });
});
