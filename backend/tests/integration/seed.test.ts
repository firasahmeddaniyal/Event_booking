import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { loadEnv } from '../../src/config/env.js';
import { FakeClock } from '../../src/domain/clock.js';
import { seedDatabase } from '../../src/services/seedService.js';
import { getTestPrisma, resetDatabase } from '../helpers/testDb.js';

describe('Database seed script (integration)', () => {
  const prisma = getTestPrisma();

  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('seeds admin from env vars, demo user, and ~15 upcoming events across all categories idempotently', async () => {
    const env = loadEnv({
      ...process.env,
      ADMIN_EMAIL: 'custom-admin@eventpass.dev',
      ADMIN_PASSWORD: 'CustomAdminPassword123!',
      ADMIN_NAME: 'Custom Admin',
    });
    const clock = new FakeClock(new Date('2026-06-01T12:00:00.000Z'));

    await seedDatabase(prisma, env, clock);
    await seedDatabase(prisma, env, clock);

    const admin = await prisma.user.findUnique({ where: { email: 'custom-admin@eventpass.dev' } });
    expect(admin).not.toBeNull();
    expect(admin?.role).toBe('ADMIN');
    expect(admin?.name).toBe('Custom Admin');

    const demoUser = await prisma.user.findUnique({ where: { email: 'demo@eventpass.dev' } });
    expect(demoUser).not.toBeNull();
    expect(demoUser?.role).toBe('USER');

    const usersCount = await prisma.user.count();
    expect(usersCount).toBe(2);

    const events = await prisma.event.findMany();
    expect(events.length).toBeGreaterThanOrEqual(15);

    const categories = new Set(events.map((e) => e.category));
    expect(categories).toEqual(new Set(['concert', 'conference', 'sports', 'theatre']));
  });
});
