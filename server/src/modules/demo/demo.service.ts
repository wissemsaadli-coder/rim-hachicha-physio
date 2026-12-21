/**
 * Demo mode: a public installation where anyone can sign in with the accounts
 * shown on the sign-in page.
 *
 * It takes two things that a real clinic never has together: DEMO_MODE=true in
 * the environment, and a database marked by the demo seed. Either one alone
 * shows no credentials, and stops a production server from starting.
 */
import type { NextFunction, Request, Response } from 'express';
import { DEMO_ACCOUNTS } from '../../config/demo.js';
import { env, isProduction } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { ClinicSettings, getClinicSettings, type IClinicSettings } from '../../models/ClinicSettings.js';
import { User } from '../../models/User.js';
import { AppError } from '../../utils/AppError.js';

export function isDemo(settings: Pick<IClinicSettings, 'isDemo'>): boolean {
  return env.DEMO_MODE && settings.isDemo === true;
}

/** What is wrong with the demo settings, or null. */
export function demoProblem({ demoMode, demoData, hasUsers }: { demoMode: boolean; demoData: boolean; hasUsers: boolean }): string | null {
  if (demoData && !demoMode) return 'This database holds demo accounts with a public password. Use a real database, or set DEMO_MODE=true for a demo.';
  if (demoMode && !demoData && hasUsers) return 'DEMO_MODE is on but this database was not made by "npm run seed:demo". Turn it off for a real clinic.';
  return null;
}

/** At startup: a production server refuses a mix of demo and real; elsewhere it only warns. */
export async function checkDemoSetup(): Promise<void> {
  const settings = await ClinicSettings.findOne({ key: 'clinic' }).select('isDemo').lean();
  const demoData = settings?.isDemo === true;
  const problem = demoProblem({ demoMode: env.DEMO_MODE, demoData, hasUsers: Boolean(await User.exists({})) });
  if (!problem) return;
  if (isProduction) throw new Error(problem);
  logger.warn(problem);
}

/** One of the shared accounts, on a running demo. */
export async function isDemoAccount(user: { email?: string }): Promise<boolean> {
  if (!env.DEMO_MODE || !DEMO_ACCOUNTS.some((a) => a.email === user.email)) return false;
  return isDemo(await getClinicSettings());
}

/** Visitors share these accounts: nobody may lock the others out of them. */
export async function assertNotDemoAccount(user: { _id: unknown }): Promise<void> {
  if (!env.DEMO_MODE) return;
  // The stored address, as the one in memory may already be changed.
  const saved = await User.findById(user._id).select('email').lean();
  if (saved && (await isDemoAccount(saved))) throw AppError.forbidden('DEMO_LOCKED');
}

/** For what a public demo must not do: send messages, host visitors' files. */
export async function blockedInDemo(_req: Request, _res: Response, next: NextFunction) {
  if (env.DEMO_MODE && isDemo(await getClinicSettings())) throw AppError.forbidden('DEMO_LOCKED');
  next();
}
