import type { Request } from 'express';
import type { z } from 'zod';
import { ValidationError } from '../domain/errors.js';

/**
 * Validates unknown input against a Zod schema and throws a unified ValidationError on failure.
 */
export function parseOrThrow<T>(
  schema: z.ZodType<T, z.ZodTypeDef, unknown>,
  data: unknown,
  message: string,
): T {
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    throw new ValidationError(message, parsed.error.flatten());
  }
  return parsed.data;
}

/**
 * Extracts a required route parameter and raises ValidationError if missing.
 */
export function getRequiredParam(req: Request, name = 'id'): string {
  const value = req.params[name];
  if (!value || typeof value !== 'string') {
    throw new ValidationError(`Route parameter "${name}" is required`);
  }
  return value;
}
