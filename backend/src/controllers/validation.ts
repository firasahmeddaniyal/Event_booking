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
