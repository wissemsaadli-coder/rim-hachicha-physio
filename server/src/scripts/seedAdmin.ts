/**
 * Creates the first admin account from SEED_ADMIN_* variables.
 * Safe to run more than once: it does nothing if an admin already exists.
 */
import { z } from 'zod';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { User } from '../models/User.js';
import { emailSchema, passwordSchema } from '../utils/validation.js';

const seedSchema = z.object({
  SEED_ADMIN_EMAIL: emailSchema,
  SEED_ADMIN_PASSWORD: passwordSchema,
  SEED_ADMIN_FIRST_NAME: z.string().min(1).default('Rim'),
  SEED_ADMIN_LAST_NAME: z.string().min(1).default('Hachicha'),
});

async function run() {
  const vars = seedSchema.parse(process.env);
  await connectDatabase(env.MONGODB_URI);
  await User.syncIndexes();
  const existing = await User.findOne({ role: 'admin' });
  if (existing) {
    logger.info('An admin account already exists, nothing to do.');
    return;
  }
  const admin = new User({
    role: 'admin',
    email: vars.SEED_ADMIN_EMAIL,
    firstName: vars.SEED_ADMIN_FIRST_NAME,
    lastName: vars.SEED_ADMIN_LAST_NAME,
    mustChangePassword: true,
  });
  await admin.setPassword(vars.SEED_ADMIN_PASSWORD);
  await admin.save();
  logger.info({ email: admin.email }, 'Admin account created. You will be asked to change the password at first login.');
}

run()
  .catch((err) => {
    logger.fatal({ err }, 'Seeding failed');
    process.exitCode = 1;
  })
  .finally(() => disconnectDatabase());
