import type { Request, Response } from 'express';
import { z } from 'zod';
import { UnauthorizedError, ValidationError } from '../domain/errors.js';
import type { AuthService } from '../services/authService.js';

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
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid registration payload', parsed.error.flatten());
    }

    const result = await this.authService.register(parsed.data);
    res.status(201).json(result);
  };

  login = async (req: Request, res: Response): Promise<void> => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid login payload', parsed.error.flatten());
    }

    const result = await this.authService.login(parsed.data);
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
