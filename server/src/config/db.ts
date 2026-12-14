import mongoose from 'mongoose';
import { logger } from './logger.js';

// NoSQL injection is prevented at the edge: every route validates its input with
// zod, so values reaching queries are plain strings, numbers and dates, never
// objects with operators such as $ne or $gt.
mongoose.set('strictQuery', true);

export async function connectDatabase(uri: string): Promise<typeof mongoose> {
  mongoose.connection.on('error', (err) => logger.error({ err }, 'MongoDB connection error'));
  mongoose.connection.on('disconnected', () => logger.warn('MongoDB disconnected'));
  const conn = await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  logger.info({ db: conn.connection.name }, 'MongoDB connected');
  return conn;
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
}
