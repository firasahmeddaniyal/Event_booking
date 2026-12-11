import type { ZodSchema } from 'zod';
import { ValidationError } from '../domain/errors.js';

/**
 * Validates unknown input against a Zod schema and throws a unified ValidationError on failure.
 */
export function parseOrThrow<T>(schema: ZodSchema<T>, data: unknown, message: string): T {
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    throw new ValidationError(message, parsed.error.flatten());
  }
  return parsed.data;
}
