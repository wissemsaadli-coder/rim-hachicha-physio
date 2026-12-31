/**
 * Keeps a public demo filled and fresh on hosts without a shell or cron jobs.
 *
 * It runs at startup only, before the server accepts visitors, so data never
 * disappears under someone trying the app. A host that stops idle servers
 * restarts this one often enough.
 */
import mongoose from 'mongoose';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { ClinicSettings } from '../../models/ClinicSettings.js';
import { User } from '../../models/User.js';
import { seedDemo } from '../../scripts/demo/demoSeeder.js';

/**
 * Empties a demo database. The mark that it is a demo is kept throughout, so an
 * interrupted reset is finished at the next start. Collections are emptied, not
 * dropped with the database, which needs more rights than a hosted user has.
 */
async function wipeDemo(): Promise<void> {
  await ClinicSettings.collection.replaceOne({ key: 'clinic', isDemo: true }, { key: 'clinic', isDemo: true });
  const collections = await mongoose.connection.db!.collections();
  await Promise.all(
    collections
      .filter((c) => c.collectionName !== ClinicSettings.collection.collectionName && !c.collectionName.startsWith('system.'))
      .map((c) => c.deleteMany({})),
  );
}

/** Seeds or resets the demo when due. Returns what it did. Never touches a real clinic's data. */
export async function prepareDemo(now = new Date()): Promise<'seeded' | 'reset' | 'kept'> {
  if (!env.DEMO_MODE || env.DEMO_RESET_HOURS === 0) return 'kept';

  const settings = await ClinicSettings.findOne({ key: 'clinic' }).select('isDemo demoSeededAt').lean();
  const demoData = settings?.isDemo === true;
  // Accounts without the demo mark: a real clinic. checkDemoSetup then refuses to start.
  if (!demoData && (await User.exists({}))) return 'kept';

  const age = settings?.demoSeededAt ? now.getTime() - settings.demoSeededAt.getTime() : Infinity;
  if (demoData && age < env.DEMO_RESET_HOURS * 3_600_000) return 'kept';

  if (demoData) await wipeDemo();
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
  const summary = await seedDemo({ now });
  logger.info({ patients: summary.patients }, demoData ? 'Demo clinic reset' : 'Demo clinic created');
  return demoData ? 'reset' : 'seeded';
}
