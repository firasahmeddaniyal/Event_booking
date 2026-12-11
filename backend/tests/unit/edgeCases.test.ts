import express from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { FakeClock } from '../../src/domain/clock.js';
import { ConflictError, NotFoundError, ValidationError } from '../../src/domain/errors.js';
import { createRequireAuth, requireRole } from '../../src/middleware/authMiddleware.js';
import { errorHandler } from '../../src/middleware/errorHandler.js';
import { normalizeSqliteUrl, withSqliteRetry } from '../../src/repositories/prismaClient.js';
import { AuthService } from '../../src/services/authService.js';
import { JwtTokenService } from '../../src/services/crypto.js';
import { EventService } from '../../src/services/eventService.js';
import {
  FakeEventRepository,
  FakePasswordHasher,
  FakeTokenService,
  FakeUserRepository,
} from '../helpers/fakes.js';

describe('Backend edge cases and defensive guards', () => {
  it('handles unexpected errors in global errorHandler without leaking internals', async () => {
    const app = express();
    app.get('/boom', () => {
      throw new Error('sensitive internal db detail');
    });
    app.use(errorHandler);

    const res = await request(app).get('/boom');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred',
      },
    });
  });

  it('rejects empty Bearer token and missing req.user in auth/role middlewares', async () => {
    const tokenService = new FakeTokenService();
    const app = express();
    app.get('/protected', createRequireAuth(tokenService), (_req, res) => res.json({ ok: true }));
    app.get('/role-only', requireRole('ADMIN'), (_req, res) => res.json({ ok: true }));
    app.use(errorHandler);

    const emptyBearer = await request(app).get('/protected').set('Authorization', 'Bearer   ');
    expect(emptyBearer.status).toBe(401);

    const missingUser = await request(app).get('/role-only');
    expect(missingUser.status).toBe(401);
  });

  it('rejects JWT tokens with invalid or incomplete payload claims', () => {
    const secret = 'test-secret-key-at-least-32-characters-long';
    const service = new JwtTokenService(secret, '1h');
    const badClaimsToken = jwt.sign({ sub: '123', email: 'a@b.com', role: 'SUPERUSER' }, secret);

    expect(() => service.verify(badClaimsToken)).toThrow('Invalid authentication token');
  });

  it('rejects getCurrentUser when user no longer exists', async () => {
    const service = new AuthService(
      new FakeUserRepository(),
      new FakePasswordHasher(),
      new FakeTokenService(),
    );

    await expect(service.getCurrentUser('non-existent-id')).rejects.toThrow(
      'Authenticated user no longer exists',
    );
  });

  it('enforces EventService blank code, past update date, seatsAvailable recalculation, and missing id', async () => {
    const clock = new FakeClock(new Date('2026-06-01T12:00:00.000Z'));
    const repo = new FakeEventRepository();
    const service = new EventService(repo, clock);

    await expect(
      service.createEvent({
        code: '   ',
        name: 'Blank Code',
        venue: 'Hall',
        category: 'concert',
        startsAt: new Date('2026-07-01T12:00:00.000Z'),
        ticketPriceCents: 1000,
        seatsAvailable: 10,
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    const event = await service.createEvent({
      code: 'EDGE-1',
      name: 'Edge Show',
      venue: 'Hall',
      category: 'concert',
      startsAt: new Date('2026-07-01T12:00:00.000Z'),
      ticketPriceCents: 1000,
      seatsAvailable: 20,
    });

    repo.setSoldSeatsForTest(event.id, 5);

    await expect(service.updateEvent('missing-id', { name: 'X' })).rejects.toBeInstanceOf(
      NotFoundError,
    );
    await expect(service.updateEvent(event.id, { code: '   ' })).rejects.toBeInstanceOf(
      ValidationError,
    );
    await expect(
      service.updateEvent(event.id, { startsAt: new Date('2026-05-01T00:00:00.000Z') }),
    ).rejects.toBeInstanceOf(ValidationError);

    const updated = await service.updateEvent(event.id, {
      venue: 'New Hall',
      category: 'theatre',
      startsAt: new Date('2026-08-01T12:00:00.000Z'),
      ticketPriceCents: 2500,
      seatsAvailable: 10,
    });
    expect(updated.totalSeats).toBe(15);
    expect(updated.seatsAvailable).toBe(10);
  });

  it('normalizes SQLite URLs and retries transient lock errors without swallowing AppError', async () => {
    expect(normalizeSqliteUrl('file:./dev.db')).toBe(
      'file:./dev.db?connection_limit=1&socket_timeout=15',
    );
    expect(normalizeSqliteUrl('file:./dev.db?mode=rwc')).toBe(
      'file:./dev.db?mode=rwc&connection_limit=1&socket_timeout=15',
    );
    expect(normalizeSqliteUrl('file:./dev.db?connection_limit=1')).toBe(
      'file:./dev.db?connection_limit=1',
    );
    expect(normalizeSqliteUrl('postgresql://localhost:5432/db')).toBe(
      'postgresql://localhost:5432/db',
    );

    const flaky = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error('SQLITE_BUSY: database is locked'))
      .mockResolvedValueOnce('ok');

    await expect(withSqliteRetry(flaky, 3)).resolves.toBe('ok');
    expect(flaky).toHaveBeenCalledTimes(2);

    const domainErrFn = vi.fn<() => Promise<string>>().mockRejectedValue(new ConflictError('nope'));
    await expect(withSqliteRetry(domainErrFn, 5)).rejects.toBeInstanceOf(ConflictError);
    expect(domainErrFn).toHaveBeenCalledTimes(1);

    const alwaysLocked = vi
      .fn<() => Promise<string>>()
      .mockRejectedValue(new Error('database is locked'));
    await expect(withSqliteRetry(alwaysLocked, 2)).rejects.toThrow('database is locked');
    expect(alwaysLocked).toHaveBeenCalledTimes(2);
  });
});
