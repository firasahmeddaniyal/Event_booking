import { describe, expect, it } from 'vitest';
import request from 'supertest';
import {
  AppError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '../../src/domain/errors.js';
import { FakeClock, SystemClock } from '../../src/domain/clock.js';
import { createApp } from '../../src/app.js';

describe('Domain errors and Clock', () => {
  it('constructs typed AppError subclasses with expected HTTP statuses and codes', () => {
    const val = new ValidationError('Invalid input', { field: 'email' });
    expect(val).toBeInstanceOf(AppError);
    expect(val.statusCode).toBe(400);
    expect(val.code).toBe('VALIDATION_ERROR');
    expect(val.details).toEqual({ field: 'email' });

    expect(new UnauthorizedError().statusCode).toBe(401);
    expect(new ForbiddenError().statusCode).toBe(403);
    expect(new NotFoundError().statusCode).toBe(404);
    expect(new ConflictError().statusCode).toBe(409);
  });

  it('provides controllable deterministic time via FakeClock and current time via SystemClock', () => {
    const initial = new Date('2026-06-01T10:00:00.000Z');
    const clock = new FakeClock(initial);
    expect(clock.now().toISOString()).toBe('2026-06-01T10:00:00.000Z');

    clock.advanceByMs(60_000);
    expect(clock.now().toISOString()).toBe('2026-06-01T10:01:00.000Z');

    const next = new Date('2026-07-01T00:00:00.000Z');
    clock.setNow(next);
    expect(clock.now().toISOString()).toBe('2026-07-01T00:00:00.000Z');

    const sys = new SystemClock();
    expect(sys.now()).toBeInstanceOf(Date);
  });
});

describe('Core Express app infrastructure', () => {
  it('returns 200 on GET /api/health with security headers', async () => {
    const app = createApp();
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it('returns 404 with consistent error envelope for unknown routes', async () => {
    const app = createApp();
    const res = await request(app).get('/api/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: expect.any(String),
      },
    });
  });

  it('returns 400 with consistent error envelope on malformed JSON body', async () => {
    const app = createApp();
    const res = await request(app)
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{"broken":');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: {
        code: 'INVALID_JSON',
        message: expect.any(String),
      },
    });
  });
});
