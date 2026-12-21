import { Router } from 'express';
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '../../config/demo.js';
import { getClinicSettings } from '../../models/ClinicSettings.js';
import { User } from '../../models/User.js';
import { AppError } from '../../utils/AppError.js';
import { isDemo } from './demo.service.js';

export const demoRouter = Router();

/** Accounts to try, for the sign-in page. Does not exist outside a demo. */
demoRouter.get('/', async (_req, res) => {
  if (!isDemo(await getClinicSettings())) throw AppError.notFound('ROUTE_NOT_FOUND');
  // An admin created beforehand keeps their own account, so only list what the seed made.
  const existing = new Set((await User.find({ email: { $in: DEMO_ACCOUNTS.map((a) => a.email) }, isActive: true }).select('email').lean()).map((u) => u.email));
  res.set('Cache-Control', 'no-store');
  res.json({ password: DEMO_PASSWORD, accounts: DEMO_ACCOUNTS.filter((a) => existing.has(a.email)) });
});
