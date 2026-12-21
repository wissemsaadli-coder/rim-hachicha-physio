import type { CookieOptions, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env, isProduction } from '../../config/env.js';
import type { Role } from '../../config/permissions.js';

export const ACCESS_COOKIE = 'access_token';
export const REFRESH_COOKIE = 'refresh_token';
const JWT_ISSUER = 'physio-platform-api';
const JWT_AUDIENCE = 'physio-platform-web';

export interface AccessTokenPayload {
  sub: string;
  role: Role;
  /** Must match the user's current tokenVersion, otherwise the token is stale. */
  tv: number;
  /** Expiry, seconds since epoch (set by jwt). */
  exp?: number;
}

export function signAccessToken(payload: Omit<AccessTokenPayload, 'exp'>): string {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
    algorithm: 'HS256',
  });
}

export function verifyAccessToken(token: string): AccessTokenPayload | null {
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      algorithms: ['HS256'],
    });
    if (typeof decoded !== 'object' || typeof decoded.sub !== 'string') return null;
    return { sub: decoded.sub, role: decoded.role as Role, tv: Number(decoded.tv), exp: decoded.exp };
  } catch {
    return null;
  }
}

function baseCookie(): CookieOptions {
  return { httpOnly: true, secure: isProduction, sameSite: 'strict' };
}

export function setAuthCookies(
  res: Response,
  accessToken: string,
  refreshToken: string,
  refreshExpires: Date,
  persistent: boolean,
): void {
  res.cookie(ACCESS_COOKIE, accessToken, {
    ...baseCookie(),
    path: '/api',
    maxAge: env.ACCESS_TOKEN_TTL_SECONDS * 1000,
  });
  res.cookie(REFRESH_COOKIE, refreshToken, {
    ...baseCookie(),
    // Only sent to the auth endpoints, never to the rest of the API.
    path: '/api/auth',
    ...(persistent ? { expires: refreshExpires } : {}),
  });
}

export function clearAuthCookies(res: Response): void {
  res.clearCookie(ACCESS_COOKIE, { ...baseCookie(), path: '/api' });
  res.clearCookie(REFRESH_COOKIE, { ...baseCookie(), path: '/api/auth' });
}
