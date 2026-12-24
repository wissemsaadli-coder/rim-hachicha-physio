import type { CookieOptions, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env, isProduction } from '../../config/env.js';
import type { Role } from '../../config/permissions.js';

export const ACCESS_COOKIE = 'access_token';
export const REFRESH_COOKIE = 'refresh_token';
const JWT_ISSUER = 'physio-platform-api';
const JWT_AUDIENCE = 'physio-platform-web';

/**
 * The phone app has no browser protecting cookies for it. It says so with this
 * header, receives its tokens in the response body and keeps them in the
 * phone's secure storage. The two ways never mix: a mobile request is never
 * answered from cookies, so a script on the website cannot use this header to
 * read the tokens the httpOnly cookies hide.
 */
export const CLIENT_HEADER = 'x-client';

export function isMobileClient(req: Request): boolean {
  return req.get(CLIENT_HEADER) === 'mobile';
}

/** The access token of a request: the app's Authorization header, or the browser's cookie. */
export function accessTokenOf(req: Request): string | undefined {
  const bearer = /^Bearer (\S+)$/.exec(req.get('authorization') ?? '');
  return bearer?.[1] ?? (req.cookies?.[ACCESS_COOKIE] as string | undefined);
}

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
