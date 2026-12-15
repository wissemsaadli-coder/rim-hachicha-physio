/**
 * Fills a database with a realistic demo clinic to try every screen:
 *   npm run seed:demo             refuses if the clinic already has patients
 *   npm run seed:demo -- --reset  wipes the database first (never on production)
 *
 * Every demo account uses the password printed at the end.
 */
import mongoose from 'mongoose';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env, isProduction } from '../config/env.js';
import { logger } from '../config/logger.js';
import { Appointment } from '../models/Appointment.js';
import { User } from '../models/User.js';
import { DEMO_PASSWORD } from './demo/demoData.js';
import { seedDemo } from './demo/demoSeeder.js';

async function run() {
  const reset = process.argv.includes('--reset');
  if (isProduction) throw new Error('The demo seed never runs with NODE_ENV=production.');

  const conn = await connectDatabase(env.MONGODB_URI);
  const dbName = conn.connection.name;
  if (reset) {
    await mongoose.connection.dropDatabase();
    logger.warn({ db: dbName }, 'Database wiped (--reset).');
  } else if ((await User.exists({ role: { $in: ['client', 'staff'] } })) || (await Appointment.exists({}))) {
    throw new Error(
      `The database "${dbName}" already has patients, staff or appointments. Use a fresh database, or run "npm run seed:demo -- --reset" to wipe it first.`,
    );
  }
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));

  const existingAdmin = reset ? null : await User.findOne({ role: 'admin' });
  const summary = await seedDemo({ existingAdmin });

  const accounts = [
    ['Admin (Rim)', existingAdmin ? `${summary.admin} (your own password)` : summary.admin],
    ['Secretary', summary.staff[0]],
    ['Assistant physio', summary.staff[1]],
    ['Patient in ACL rehab', 'amine.bensalah@example.com or +21698765432'],
    ['Patient, Arabic interface', 'mariem.jebali@example.com or +21625111333'],
    ['Patient, English interface', 'nour.khelifi@example.com'],
    ['New patient, request pending', 'omar.kefi@example.com'],
  ];
  const lines = [
    '',
    `Demo clinic ready in "${dbName}":`,
    `  ${summary.patients} patients, ${summary.plans} treatment plans, ${summary.sessions} sessions, ${summary.invoices} bills, ${summary.pages} website pages, ${summary.activity} activity log entries`,
    `  appointments: ${Object.entries(summary.appointments).map(([k, v]) => `${v} ${k}`).join(', ')}`,
    '',
    `Sign in at http://localhost:5173/login with password ${DEMO_PASSWORD}:`,
    ...accounts.map(([who, id]) => `  ${who!.padEnd(28)} ${id}`),
    '',
  ];
  process.stdout.write(lines.join('\n') + '\n');
}

run()
  .catch((err) => {
    logger.error({ err }, 'Demo seed failed');
    process.exitCode = 1;
  })
  .finally(() => disconnectDatabase());
