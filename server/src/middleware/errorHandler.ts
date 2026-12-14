import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { logger } from '../config/logger.js';
import { AppError } from '../utils/AppError.js';

export function notFoundHandler(_req: Request, _res: Response, next: NextFunction) {
  next(AppError.notFound('ROUTE_NOT_FOUND'));
}

// Express recognises error handlers by their four arguments.
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  let error: AppError;

  if (err instanceof AppError) {
    error = err;
  } else if (err instanceof mongoose.Error.ValidationError) {
    const details = Object.values(err.errors).map((e) => ({ path: e.path, code: e.message }));
    error = AppError.badRequest('VALIDATION_ERROR', details);
  } else if (err instanceof mongoose.Error.VersionError) {
    error = AppError.conflict('CONCURRENT_UPDATE');
  } else if (err instanceof mongoose.Error.CastError) {
    error = AppError.badRequest('INVALID_ID');
  } else if (isDuplicateKeyError(err)) {
    error = AppError.conflict('DUPLICATE_VALUE', { fields: Object.keys(err.keyPattern ?? {}) });
  } else if (isBodyParserError(err)) {
    error = new AppError(err.status ?? 400, err.type === 'entity.too.large' ? 'PAYLOAD_TOO_LARGE' : 'INVALID_JSON');
  } else {
    logger.error({ err, url: req.originalUrl, method: req.method }, 'Unhandled error');
    error = new AppError(500, 'INTERNAL_ERROR');
  }

  if (error.status >= 500) {
    logger.error({ err, code: error.code }, 'Server error');
  }

  res.status(error.status).json({
    error: { code: error.code, ...(error.details !== undefined ? { details: error.details } : {}) },
  });
}

function isDuplicateKeyError(err: unknown): err is { code: number; keyPattern?: Record<string, unknown> } {
  return typeof err === 'object' && err !== null && (err as { code?: unknown }).code === 11000;
}

function isBodyParserError(err: unknown): err is { type: string; status?: number } {
  return typeof err === 'object' && err !== null && typeof (err as { type?: unknown }).type === 'string' &&
    String((err as { type: string }).type).startsWith('entity.');
}
