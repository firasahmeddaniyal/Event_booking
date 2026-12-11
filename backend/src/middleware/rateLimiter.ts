import rateLimit from 'express-rate-limit';
import { buildErrorBody } from './errorHandler.js';

export function createAuthRateLimiter(maxRequests = 30) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      res
        .status(429)
        .json(
          buildErrorBody(
            'RATE_LIMITED',
            'Too many authentication attempts. Please try again later.',
          ),
        );
    },
  });
}
