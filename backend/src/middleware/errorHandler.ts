import type { ErrorRequestHandler, RequestHandler } from 'express';
import { AppError, NotFoundError } from '../domain/errors.js';

interface JsonSyntaxError extends SyntaxError {
  status?: number;
  type?: string;
}

interface ErrorResponseBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

/**
 * Formats all API error responses using the unified error envelope.
 */
export function buildErrorBody(
  code: string,
  message: string,
  details?: unknown,
): ErrorResponseBody {
  return {
    error: {
      code,
      message,
      ...(details !== undefined ? { details } : {}),
    },
  };
}

/**
 * Converts unmatched Express routes into a structured 404 NotFoundError.
 */
export const notFoundHandler: RequestHandler = (_req, _res, next) => {
  next(new NotFoundError('Route not found'));
};

/**
 * Global Express error-handling middleware translating domain and parse errors into JSON responses.
 */
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  const jsonErr = err as JsonSyntaxError;
  if (jsonErr instanceof SyntaxError && jsonErr.type === 'entity.parse.failed') {
    res.status(400).json(buildErrorBody('INVALID_JSON', 'Malformed JSON request body'));
    return;
  }

  if (err instanceof AppError) {
    res.status(err.statusCode).json(buildErrorBody(err.code, err.message, err.details));
    return;
  }

  res.status(500).json(buildErrorBody('INTERNAL_SERVER_ERROR', 'An unexpected error occurred'));
};
