import { randomUUID } from 'node:crypto';
import type { Request } from 'express';
import type { Types } from 'mongoose';
import { env } from '../../config/env.js';
import { RefreshToken } from '../../models/RefreshToken.js';
import { realtime } from '../../realtime/realtime.js';
import {
  DUMMY_PASSWORD_HASH,
  LOCK_DURATION_MS,
  MAX_FAILED_LOGINS,
  User,
  type UserDocument,
} from '../../models/User.js';
import { AppError } from '../../utils/AppError.js';
import { audit } from '../../utils/audit.js';
import { randomToken, sha256 } from '../../utils/crypto.js';
import { phoneSchema } from '../../utils/validation.js';
import bcrypt from 'bcryptjs';
import type { z } from 'zod';
import { getClinicSettings } from '../../models/ClinicSettings.js';
import { assertNotDemoAccount, isDemoAccount } from '../demo/demo.service.js';
import type { registerSchema } from './auth.schemas.js';
import { signAccessToken } from './tokens.js';

export interface IssuedTokens {
  accessToken: string;
  refreshToken: string;
  refreshExpires: Date;
  rememberMe: boolean;
}

function findByIdentifier(identifier: string) {
  if (identifier.includes('@')) {
    return User.findOne({ email: identifier.toLowerCase() });
  }
  const phone = phoneSchema.safeParse(identifier);
  if (!phone.success) return null;
  return User.findOne({ phone: phone.data });
}

export async function login(
  req: Request,
  identifier: string,
  password: string,
  rememberMe: boolean,
): Promise<{ user: UserDocument; tokens: IssuedTokens }> {
  const query = findByIdentifier(identifier);
  const user = query
    ? await query.select('+passwordHash +failedLoginAttempts +lockUntil +tokenVersion')
    : null;

  if (!user) {
    // Spend the same time as a real check so attackers cannot discover accounts.
    await bcrypt.compare(password, DUMMY_PASSWORD_HASH);
    throw AppError.unauthorized('INVALID_CREDENTIALS');
  }

  const valid = await user.verifyPassword(password);
  // A locked account says so only to someone who knows its password: to anyone
  // else it answers like an unknown account, so a lockout never confirms that
  // an account exists. Wrong attempts while locked do not extend the lock.
  if (user.isLocked()) {
    if (valid) throw new AppError(423, 'ACCOUNT_LOCKED');
    throw AppError.unauthorized('INVALID_CREDENTIALS');
  }
  if (!valid) {
    // Anyone can try the public demo accounts: locking them would close the demo to everyone.
    if (await isDemoAccount(user)) throw AppError.unauthorized('INVALID_CREDENTIALS');
    user.failedLoginAttempts = (user.failedLoginAttempts ?? 0) + 1;
    if (user.failedLoginAttempts >= MAX_FAILED_LOGINS) {
      user.lockUntil = new Date(Date.now() + LOCK_DURATION_MS);
      user.failedLoginAttempts = 0;
      await audit(req, { action: 'auth.account_locked', actor: user._id, targetType: 'User', targetId: user._id });
    }
    await user.save();
    throw AppError.unauthorized('INVALID_CREDENTIALS');
  }

  if (!user.isActive) {
    throw AppError.forbidden('ACCOUNT_DISABLED');
  }

  user.failedLoginAttempts = 0;
  user.lockUntil = undefined;
  user.lastLoginAt = new Date();
  await user.save();

  const tokens = await issueTokens(req, user, rememberMe, randomUUID());
  await audit(req, { action: 'auth.login', actor: user._id });
  return { user, tokens };
}

/**
 * A visitor opens their own patient account. They get the rights of any patient:
 * their own data only, and appointment requests that the clinic accepts or not.
 */
export async function register(
  req: Request,
  input: z.infer<typeof registerSchema>,
  rememberMe = false,
): Promise<{ user: UserDocument; tokens: IssuedTokens }> {
  if (!(await getClinicSettings()).allowSignup) throw AppError.forbidden('SIGNUP_CLOSED');
  const { password, ...profile } = input;
  const user = new User({ ...profile, role: 'client', selfRegistered: true, lastLoginAt: new Date() });
  await user.setPassword(password);
  // A phone or email already in use fails on the unique index (DUPLICATE_VALUE).
  await user.save();
  const tokens = await issueTokens(req, user, rememberMe, randomUUID());
  await audit(req, { action: 'user.registered', actor: user._id, patient: user._id, targetType: 'User', targetId: user._id });
  realtime.patientsChanged();
  return { user, tokens };
}

async function issueTokens(
  req: Request,
  user: UserDocument,
  rememberMe: boolean,
  family: string,
): Promise<IssuedTokens> {
  const days = rememberMe ? env.REFRESH_TOKEN_REMEMBER_TTL_DAYS : env.REFRESH_TOKEN_TTL_DAYS;
  const refreshExpires = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  const refreshToken = randomToken();
  await RefreshToken.create({
    user: user._id,
    tokenHash: sha256(refreshToken),
    family,
    expiresAt: refreshExpires,
    rememberMe,
    userAgent: req.get('user-agent')?.slice(0, 300),
    ip: req.ip,
  });
  const accessToken = signAccessToken({ sub: String(user._id), role: user.role, tv: user.tokenVersion ?? 0 });
  return { accessToken, refreshToken, refreshExpires, rememberMe };
}

/**
 * Rotates the refresh token. If a token that was already rotated is presented
 * again, it was probably stolen: the whole family is revoked.
 */
export async function refresh(req: Request, presented: string | undefined): Promise<{ user: UserDocument; tokens: IssuedTokens }> {
  if (!presented) throw AppError.unauthorized('REFRESH_TOKEN_MISSING');
  const stored = await RefreshToken.findOne({ tokenHash: sha256(presented) });
  if (!stored || stored.expiresAt.getTime() <= Date.now()) {
    throw AppError.unauthorized('REFRESH_TOKEN_INVALID');
  }
  if (stored.revokedAt) {
    await RefreshToken.updateMany({ family: stored.family, revokedAt: null }, { revokedAt: new Date() });
    await audit(req, { action: 'auth.refresh_token_reuse', actor: stored.user, metadata: { family: stored.family } });
    throw AppError.unauthorized('REFRESH_TOKEN_REUSED');
  }

  const user = await User.findById(stored.user).select('+tokenVersion');
  if (!user || !user.isActive) {
    stored.revokedAt = new Date();
    await stored.save();
    throw AppError.unauthorized('REFRESH_TOKEN_INVALID');
  }

  const tokens = await issueTokens(req, user, stored.rememberMe, stored.family);
  const replacement = await RefreshToken.findOne({ tokenHash: sha256(tokens.refreshToken) }).select('_id');
  stored.revokedAt = new Date();
  stored.replacedBy = replacement?._id;
  await stored.save();
  return { user, tokens };
}

export async function logout(presented: string | undefined): Promise<void> {
  if (!presented) return;
  const stored = await RefreshToken.findOne({ tokenHash: sha256(presented) });
  if (stored) {
    await RefreshToken.updateMany({ family: stored.family, revokedAt: null }, { revokedAt: new Date() });
  }
}

/** Invalidates every access and refresh token of a user. */
/** Whether the session behind this refresh token was started with "remember me". */
export async function isRemembered(presented: string | undefined): Promise<boolean> {
  if (!presented) return false;
  const stored = await RefreshToken.findOne({ tokenHash: sha256(presented) }).select('rememberMe');
  return Boolean(stored?.rememberMe);
}

export async function revokeAllSessions(userId: Types.ObjectId | string): Promise<void> {
  await RefreshToken.updateMany({ user: userId, revokedAt: null }, { revokedAt: new Date() });
  await User.updateOne({ _id: userId }, { $inc: { tokenVersion: 1 } });
  realtime.disconnectUser(userId);
}

export async function changePassword(
  req: Request,
  user: UserDocument,
  currentPassword: string,
  newPassword: string,
  rememberMe = false,
): Promise<IssuedTokens> {
  await assertNotDemoAccount(user);
  const withHash = await User.findById(user._id).select('+passwordHash +tokenVersion');
  if (!withHash) throw AppError.unauthorized();
  if (!(await withHash.verifyPassword(currentPassword))) {
    throw AppError.badRequest('CURRENT_PASSWORD_INCORRECT');
  }
  await withHash.setPassword(newPassword);
  withHash.mustChangePassword = false;
  await withHash.save();
  await revokeAllSessions(withHash._id);
  await audit(req, { action: 'auth.password_changed', actor: withHash._id });

  // Keep the current device signed in with fresh tokens, remembered as before.
  const fresh = await User.findById(withHash._id).select('+tokenVersion');
  return issueTokens(req, fresh!, rememberMe, randomUUID());
}
