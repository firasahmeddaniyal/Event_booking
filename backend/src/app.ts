import type { PrismaClient } from '@prisma/client';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { loadEnv, type EnvConfig } from './config/env.js';
import type { Clock } from './domain/clock.js';
import { SystemClock } from './domain/clock.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createPrismaClient } from './repositories/prismaClient.js';
import { PrismaUserRepository } from './repositories/prismaUserRepository.js';
import { PrismaEventRepository } from './repositories/prismaEventRepository.js';
import { PrismaBookingRepository } from './repositories/prismaBookingRepository.js';
import { AuthService } from './services/authService.js';
import { EventService } from './services/eventService.js';
import { BookingService } from './services/bookingService.js';
import { BcryptPasswordHasher, JwtTokenService } from './services/crypto.js';
import { AuthController } from './controllers/authController.js';
import { EventController } from './controllers/eventController.js';
import { BookingController } from './controllers/bookingController.js';
import { createRequireAuth } from './middleware/authMiddleware.js';
import { createAuthRateLimiter } from './middleware/rateLimiter.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createEventRouter } from './routes/eventRoutes.js';
import { createBookingRouter } from './routes/bookingRoutes.js';

export interface AppDependencies {
  env?: EnvConfig;
  prisma?: PrismaClient;
  clock?: Clock;
  authRateLimitMax?: number;
}

/**
 * Constructs and wires the Express application with constructor-injected services and repositories.
 */
export function createApp(deps: AppDependencies = {}): express.Express {
  const env = deps.env ?? loadEnv();
  const prisma = deps.prisma ?? createPrismaClient(env.DATABASE_URL);
  const clock = deps.clock ?? new SystemClock();

  const userRepo = new PrismaUserRepository(prisma);
  const eventRepo = new PrismaEventRepository(prisma);
  const bookingRepo = new PrismaBookingRepository(prisma);
  const passwordHasher = new BcryptPasswordHasher();
  const tokenService = new JwtTokenService(env.JWT_SECRET, env.JWT_EXPIRES_IN);

  const authService = new AuthService(userRepo, passwordHasher, tokenService);
  const eventService = new EventService(eventRepo, clock);
  const bookingService = new BookingService(bookingRepo, clock);

  const requireAuth = createRequireAuth(tokenService);
  const authRateLimiter = createAuthRateLimiter(
    deps.authRateLimitMax ?? (env.NODE_ENV === 'test' ? 1000 : 30),
  );

  const authController = new AuthController(authService);
  const eventController = new EventController(eventService);
  const bookingController = new BookingController(bookingService);

  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(',').map((origin) => origin.trim()),
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  app.use('/api/auth', createAuthRouter(authController, requireAuth, authRateLimiter));
  app.use('/api/events', createEventRouter(eventController, bookingController, requireAuth));
  app.use('/api/bookings', createBookingRouter(bookingController, requireAuth));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
