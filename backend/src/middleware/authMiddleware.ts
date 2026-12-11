import type { RequestHandler } from 'express';
import { ForbiddenError, UnauthorizedError } from '../domain/errors.js';
import type { TokenService } from '../domain/ports.js';
import type { Role } from '../domain/types.js';

export function createRequireAuth(tokenService: TokenService): RequestHandler {
  return (req, _res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      next(new UnauthorizedError('Missing or malformed Authorization header'));
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      next(new UnauthorizedError('Missing authentication token'));
      return;
    }

    const payload = tokenService.verify(token);
    req.user = payload;
    next();
  };
}

export function requireRole(...roles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) {
      next(new UnauthorizedError('Authentication required'));
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(new ForbiddenError('You do not have permission to perform this action'));
      return;
    }
    next();
  };
}
