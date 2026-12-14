import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, inject } from 'vitest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI ??= 'mongodb://placeholder/test';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-that-is-long-enough-1234567890';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-that-is-long-enough-0987654321';

beforeAll(async () => {
  // A separate database per test file, so files can run in parallel.
  const base = inject('mongoUri');
  await mongoose.connect(base, { dbName: `test_${randomUUID().replace(/-/g, '')}` });
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
});

afterEach(async () => {
  const collections = await mongoose.connection.db!.collections();
  await Promise.all(collections.map((c) => c.deleteMany({})));
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});
