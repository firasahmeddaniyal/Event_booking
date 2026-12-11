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
import { AuthService } from './services/authService.js';
import { BcryptPasswordHasher, JwtTokenService } from './services/crypto.js';
import { AuthController } from './controllers/authController.js';
import { createRequireAuth } from './middleware/authMiddleware.js';
import { createAuthRateLimiter } from './middleware/rateLimiter.js';
import { createAuthRouter } from './routes/authRoutes.js';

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
  const _clock = deps.clock ?? new SystemClock();

  const userRepo = new PrismaUserRepository(prisma);
  const passwordHasher = new BcryptPasswordHasher();
  const tokenService = new JwtTokenService(env.JWT_SECRET, env.JWT_EXPIRES_IN);
  const authService = new AuthService(userRepo, passwordHasher, tokenService);

  const requireAuth = createRequireAuth(tokenService);
  const authRateLimiter = createAuthRateLimiter(
    deps.authRateLimitMax ?? (env.NODE_ENV === 'test' ? 1000 : 30),
  );
  const authController = new AuthController(authService);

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

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
