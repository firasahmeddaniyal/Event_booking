import type { ErrorRequestHandler, RequestHandler } from 'express';
import { AppError, NotFoundError } from '../domain/errors.js';

interface JsonSyntaxError extends SyntaxError {
  status?: number;
  type?: string;
}

export const notFoundHandler: RequestHandler = (_req, _res, next) => {
  next(new NotFoundError('Route not found'));
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  const jsonErr = err as JsonSyntaxError;
  if (jsonErr instanceof SyntaxError && jsonErr.type === 'entity.parse.failed') {
    res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body',
      },
    });
    return;
  }

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    });
    return;
  }

  res.status(500).json({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred',
    },
  });
};
