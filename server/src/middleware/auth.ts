import type { NextFunction, Request, Response } from 'express';
import { hasPermission, type Permission, type Role } from '../config/permissions.js';
import { ACCESS_COOKIE, verifyAccessToken } from '../modules/auth/tokens.js';
import { User, type UserDocument } from '../models/User.js';
import { AppError } from '../utils/AppError.js';

declare module 'express-serve-static-core' {
  interface Request {
    user?: UserDocument;
  }
}

/** Routes a user who must change their password is still allowed to call. */
const PASSWORD_CHANGE_ALLOWLIST = new Set(['/api/auth/me', '/api/auth/change-password', '/api/auth/logout']);

/**
 * Loads the user from the access token cookie on every request, so a
 * deactivation, role change or password change takes effect immediately.
 */
export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  const token = req.cookies?.[ACCESS_COOKIE] as string | undefined;
  if (!token) return next(AppError.unauthorized());
  const payload = verifyAccessToken(token);
  if (!payload) return next(AppError.unauthorized('TOKEN_INVALID'));

  const user = await User.findById(payload.sub).select('+tokenVersion');
  if (!user || !user.isActive || user.tokenVersion !== payload.tv) {
    return next(AppError.unauthorized('TOKEN_INVALID'));
  }
  if (user.mustChangePassword && !PASSWORD_CHANGE_ALLOWLIST.has(req.originalUrl.split('?')[0] ?? '')) {
    return next(AppError.forbidden('PASSWORD_CHANGE_REQUIRED'));
  }
  req.user = user;
  next();
}

export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(AppError.unauthorized());
    if (!roles.includes(req.user.role)) return next(AppError.forbidden());
    next();
  };
}

/** Passes if the user holds at least one of the given permissions. */
export function requirePermission(...permissions: Permission[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(AppError.unauthorized());
    if (!permissions.some((p) => hasPermission(req.user!, p))) return next(AppError.forbidden());
    next();
  };
}
