import { Router } from 'express';
import { effectivePermissions } from '../../config/permissions.js';
import { authenticate } from '../../middleware/auth.js';
import { authLimiter, signupLimiter } from '../../middleware/rateLimit.js';
import { getValidated, validate } from '../../middleware/validate.js';
import type { UserDocument } from '../../models/User.js';
import { changePasswordSchema, loginSchema, registerSchema, updateMeSchema } from './auth.schemas.js';
import * as authService from './auth.service.js';
import { REFRESH_COOKIE, clearAuthCookies, setAuthCookies } from './tokens.js';

export const authRouter = Router();

export function serializeSessionUser(user: UserDocument) {
  return { ...user.toJSON(), permissions: effectivePermissions(user) };
}

authRouter.post('/login', authLimiter, validate({ body: loginSchema }), async (req, res) => {
  const { body } = getValidated<{ body: typeof loginSchema }>(req);
  const { user, tokens } = await authService.login(req, body.identifier, body.password, body.rememberMe);
  setAuthCookies(res, tokens.accessToken, tokens.refreshToken, tokens.refreshExpires, tokens.rememberMe);
  res.json({ user: serializeSessionUser(user) });
});

/** Opens a patient account and signs it in, when the clinic allows it. */
authRouter.post('/register', signupLimiter, validate({ body: registerSchema }), async (req, res) => {
  const { body } = getValidated<{ body: typeof registerSchema }>(req);
  const { user, tokens } = await authService.register(req, body);
  setAuthCookies(res, tokens.accessToken, tokens.refreshToken, tokens.refreshExpires, tokens.rememberMe);
  res.status(201).json({ user: serializeSessionUser(user) });
});

authRouter.post('/refresh', async (req, res) => {
  try {
    const { user, tokens } = await authService.refresh(req, req.cookies?.[REFRESH_COOKIE]);
    setAuthCookies(res, tokens.accessToken, tokens.refreshToken, tokens.refreshExpires, tokens.rememberMe);
    res.json({ user: serializeSessionUser(user) });
  } catch (err) {
    clearAuthCookies(res);
    throw err;
  }
});

authRouter.post('/logout', async (req, res) => {
  await authService.logout(req.cookies?.[REFRESH_COOKIE]);
  clearAuthCookies(res);
  res.status(204).end();
});

authRouter.get('/me', authenticate, (req, res) => {
  res.json({ user: serializeSessionUser(req.user!) });
});

authRouter.patch('/me', authenticate, validate({ body: updateMeSchema }), async (req, res) => {
  const { body } = getValidated<{ body: typeof updateMeSchema }>(req);
  const user = req.user!;
  if (body.preferredLanguage) user.preferredLanguage = body.preferredLanguage;
  const ns = body.notificationSettings;
  if (ns) {
    if (ns.sound !== undefined) user.set('notificationSettings.sound', ns.sound);
    if (ns.desktop !== undefined) user.set('notificationSettings.desktop', ns.desktop);
    if (ns.mutedTypes) user.set('notificationSettings.mutedTypes', [...new Set(ns.mutedTypes)]);
    if (ns.email !== undefined) user.set('notificationSettings.email', ns.email);
    if (ns.whatsapp !== undefined) user.set('notificationSettings.whatsapp', ns.whatsapp);
  }
  await user.save();
  res.json({ user: serializeSessionUser(user) });
});

authRouter.post(
  '/change-password',
  authLimiter,
  authenticate,
  validate({ body: changePasswordSchema }),
  async (req, res) => {
    const { body } = getValidated<{ body: typeof changePasswordSchema }>(req);
    const remembered = await authService.isRemembered(req.cookies?.[REFRESH_COOKIE]);
    const tokens = await authService.changePassword(req, req.user!, body.currentPassword, body.newPassword, remembered);
    setAuthCookies(res, tokens.accessToken, tokens.refreshToken, tokens.refreshExpires, tokens.rememberMe);
    res.status(204).end();
  },
);
