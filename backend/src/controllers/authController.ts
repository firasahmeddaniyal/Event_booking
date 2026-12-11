import type { Request, Response } from 'express';
import { z } from 'zod';
import { UnauthorizedError } from '../domain/errors.js';
import type { AuthService } from '../services/authService.js';
import { parseOrThrow } from './validation.js';

const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
    email: z.string().trim().email('Valid email address is required').max(255),
    password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  })
  .strict();

const loginSchema = z
  .object({
    email: z.string().trim().email('Valid email address is required'),
    password: z.string().min(1, 'Password is required'),
  })
  .strict();

export class AuthController {
  constructor(private readonly authService: AuthService) {}

  register = async (req: Request, res: Response): Promise<void> => {
    const input = parseOrThrow(registerSchema, req.body, 'Invalid registration payload');
    const result = await this.authService.register(input);
    res.status(201).json(result);
  };

  login = async (req: Request, res: Response): Promise<void> => {
    const input = parseOrThrow(loginSchema, req.body, 'Invalid login payload');
    const result = await this.authService.login(input);
    res.status(200).json(result);
  };

  me = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError();
    }
    const user = await this.authService.getCurrentUser(req.user.sub);
    res.status(200).json({ user });
  };
}
