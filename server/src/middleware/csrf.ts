import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../utils/AppError.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Defence in depth on top of SameSite=strict cookies: every state-changing
 * request must carry a custom header. Browsers cannot send custom headers
 * cross-origin without a CORS preflight, which our CORS policy rejects.
 */
export function csrfGuard(req: Request, _res: Response, next: NextFunction) {
  if (SAFE_METHODS.has(req.method)) return next();
  if (req.get('x-requested-with') !== 'XMLHttpRequest') {
    return next(AppError.forbidden('CSRF_HEADER_MISSING'));
  }
  next();
}
