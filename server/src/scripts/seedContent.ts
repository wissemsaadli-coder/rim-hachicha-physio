/**
 * Adds the starter service and condition pages, published, without touching
 * pages that already exist. Safe to run more than once.
 */
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { ContentPage } from '../models/ContentPage.js';
import { User } from '../models/User.js';
import { starterPages } from './starterContent.js';

async function run() {
  await connectDatabase(env.MONGODB_URI);
  const admin = await User.findOne({ role: 'admin' });
  if (!admin) throw new Error('Create the admin account first (npm run seed:admin).');
  let added = 0;
  for (const p of starterPages) {
    const res = await ContentPage.updateOne(
      { slug: p.slug },
      { $setOnInsert: { ...p, published: true, gallery: [], videos: [], updatedBy: admin._id } },
      { upsert: true },
    );
    added += res.upsertedCount;
  }
  logger.info({ added, total: starterPages.length }, 'Starter content ready.');
}

run()
  .catch((err) => {
    logger.error({ err }, 'Seeding content failed');
    process.exitCode = 1;
  })
  .finally(() => disconnectDatabase());
