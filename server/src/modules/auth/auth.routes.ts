import { Router, type Request, type Response } from 'express';
import { effectivePermissions } from '../../config/permissions.js';
import { authenticate } from '../../middleware/auth.js';
import { authLimiter, signupLimiter } from '../../middleware/rateLimit.js';
import { getValidated, validate } from '../../middleware/validate.js';
import type { UserDocument } from '../../models/User.js';
import { changePasswordSchema, loginSchema, mobileTokenSchema, registerSchema, updateMeSchema } from './auth.schemas.js';
import * as authService from './auth.service.js';
import { REFRESH_COOKIE, clearAuthCookies, isMobileClient, setAuthCookies } from './tokens.js';

export const authRouter = Router();

export function serializeSessionUser(user: UserDocument) {
  return { ...user.toJSON(), permissions: effectivePermissions(user) };
}

/** Hands over a new session: in cookies to a browser, in the body to the phone app. */
function openSession(req: Request, res: Response, tokens: authService.IssuedTokens): { tokens?: { accessToken: string; refreshToken: string } } {
  if (isMobileClient(req)) {
    res.set('Cache-Control', 'no-store');
    return { tokens: { accessToken: tokens.accessToken, refreshToken: tokens.refreshToken } };
  }
  setAuthCookies(res, tokens.accessToken, tokens.refreshToken, tokens.refreshExpires, tokens.rememberMe);
  return {};
}

/** The refresh token of a request. The app sends it in the body, and its requests never fall back to the cookie. */
function presentedRefreshToken(req: Request): string | undefined {
  if (!isMobileClient(req)) return req.cookies?.[REFRESH_COOKIE] as string | undefined;
  const body = mobileTokenSchema.safeParse(req.body);
  return body.success ? body.data.refreshToken : undefined;
}

authRouter.post('/login', authLimiter, validate({ body: loginSchema }), async (req, res) => {
  const { body } = getValidated<{ body: typeof loginSchema }>(req);
  const { user, tokens } = await authService.login(req, body.identifier, body.password, body.rememberMe);
  res.json({ user: serializeSessionUser(user), ...openSession(req, res, tokens) });
});

/** Opens a patient account and signs it in, when the clinic allows it. */
authRouter.post('/register', signupLimiter, validate({ body: registerSchema }), async (req, res) => {
  const { body } = getValidated<{ body: typeof registerSchema }>(req);
  const { user, tokens } = await authService.register(req, body, isMobileClient(req));
  res.status(201).json({ user: serializeSessionUser(user), ...openSession(req, res, tokens) });
});

authRouter.post('/refresh', async (req, res) => {
  try {
    const { user, tokens } = await authService.refresh(req, presentedRefreshToken(req));
    res.json({ user: serializeSessionUser(user), ...openSession(req, res, tokens) });
  } catch (err) {
    if (!isMobileClient(req)) clearAuthCookies(res);
    throw err;
  }
});

authRouter.post('/logout', async (req, res) => {
  await authService.logout(presentedRefreshToken(req));
  if (!isMobileClient(req)) clearAuthCookies(res);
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
    // A phone belongs to one person, so the app always stays signed in.
    const remembered = isMobileClient(req) || (await authService.isRemembered(presentedRefreshToken(req)));
    const tokens = await authService.changePassword(req, req.user!, body.currentPassword, body.newPassword, remembered);
    const session = openSession(req, res, tokens);
    if (session.tokens) res.json(session);
    else res.status(204).end();
  },
);
