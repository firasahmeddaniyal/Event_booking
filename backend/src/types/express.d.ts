import type { TokenPayload } from '../domain/ports.js';

declare global {
  namespace Express {
    interface Request {
      user?: TokenPayload;
    }
  }
}
