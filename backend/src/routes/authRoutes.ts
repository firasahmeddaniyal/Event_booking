import { Router, type RequestHandler } from 'express';
import type { AuthController } from '../controllers/authController.js';

export function createAuthRouter(
  controller: AuthController,
  requireAuth: RequestHandler,
  authRateLimiter: RequestHandler,
): Router {
  const router = Router();

  router.post('/register', authRateLimiter, controller.register);
  router.post('/login', authRateLimiter, controller.login);
  router.get('/me', requireAuth, controller.me);

  return router;
}
