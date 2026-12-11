import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { getTestPrisma, resetDatabase } from '../helpers/testDb.js';
import { BcryptPasswordHasher } from '../../src/services/crypto.js';

describe('Auth routes (integration)', () => {
  const prisma = getTestPrisma();

  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('POST /api/auth/register creates a USER, hashes password, and never returns passwordHash', async () => {
    const app = createApp({ prisma });

    const res = await request(app).post('/api/auth/register').send({
      name: 'Jane Doe',
      email: 'Jane@Example.com',
      password: 'StrongPassword123!',
    });

    expect(res.status).toBe(201);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user).toMatchObject({
      email: 'jane@example.com',
      name: 'Jane Doe',
      role: 'USER',
    });
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(JSON.stringify(res.body)).not.toContain('StrongPassword123!');

    const dbUser = await prisma.user.findUnique({ where: { email: 'jane@example.com' } });
    expect(dbUser).not.toBeNull();
    expect(dbUser?.passwordHash).not.toBe('StrongPassword123!');
  });

  it('POST /api/auth/register rejects self-assigned role attempts and invalid inputs', async () => {
    const app = createApp({ prisma });

    const roleAttempt = await request(app).post('/api/auth/register').send({
      name: 'Attacker',
      email: 'attacker@example.com',
      password: 'StrongPassword123!',
      role: 'ADMIN',
    });

    expect(roleAttempt.status).toBe(400);
    expect(roleAttempt.body.error.code).toBe('VALIDATION_ERROR');

    const badEmail = await request(app).post('/api/auth/register').send({
      name: 'A',
      email: 'not-an-email',
      password: '123',
    });

    expect(badEmail.status).toBe(400);
    expect(badEmail.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('POST /api/auth/register rejects duplicate email with 409', async () => {
    const app = createApp({ prisma });

    await request(app).post('/api/auth/register').send({
      name: 'Jane Doe',
      email: 'jane@example.com',
      password: 'StrongPassword123!',
    });

    const dup = await request(app).post('/api/auth/register').send({
      name: 'Jane Two',
      email: 'JANE@example.com',
      password: 'StrongPassword123!',
    });

    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('CONFLICT');
  });

  it('POST /api/auth/login returns JWT for valid credentials and 401 for bad password', async () => {
    const app = createApp({ prisma });
    const hasher = new BcryptPasswordHasher();

    await prisma.user.create({
      data: {
        name: 'Admin Seed',
        email: 'admin@example.com',
        passwordHash: await hasher.hash('AdminSecret123!'),
        role: 'ADMIN',
      },
    });

    const ok = await request(app).post('/api/auth/login').send({
      email: 'ADMIN@EXAMPLE.COM',
      password: 'AdminSecret123!',
    });

    expect(ok.status).toBe(200);
    expect(ok.body.token).toEqual(expect.any(String));
    expect(ok.body.user.role).toBe('ADMIN');
    expect(ok.body.user.passwordHash).toBeUndefined();

    const fail = await request(app).post('/api/auth/login').send({
      email: 'admin@example.com',
      password: 'WrongPassword!',
    });

    expect(fail.status).toBe(401);
    expect(fail.body.error.code).toBe('UNAUTHORIZED');
  });

  it('GET /api/auth/me requires valid JWT and returns current user', async () => {
    const app = createApp({ prisma });

    const unauth = await request(app).get('/api/auth/me');
    expect(unauth.status).toBe(401);

    const badToken = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(badToken.status).toBe(401);

    const reg = await request(app).post('/api/auth/register').send({
      name: 'Sam',
      email: 'sam@example.com',
      password: 'StrongPassword123!',
    });

    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${reg.body.token as string}`);

    expect(me.status).toBe(200);
    expect(me.body.user).toMatchObject({
      email: 'sam@example.com',
      role: 'USER',
    });
    expect(me.body.user.passwordHash).toBeUndefined();
  });

  it('enforces rate limiting on auth routes', async () => {
    const app = createApp({ prisma, authRateLimitMax: 3 });

    for (let i = 0; i < 3; i += 1) {
      await request(app).post('/api/auth/login').send({
        email: 'missing@example.com',
        password: 'StrongPassword123!',
      });
    }

    const blocked = await request(app).post('/api/auth/login').send({
      email: 'missing@example.com',
      password: 'StrongPassword123!',
    });

    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('RATE_LIMITED');
  });
});
