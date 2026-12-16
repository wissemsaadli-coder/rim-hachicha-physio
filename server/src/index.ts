import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { startMessagingWorker, stopMessagingWorker } from './modules/messaging/messaging.service.js';
import { closeRealtime, initRealtime } from './realtime/realtime.js';

async function main() {
  await connectDatabase(env.MONGODB_URI);
  const app = createApp();
  const server = app.listen(env.PORT, () => logger.info(`API listening on http://localhost:${env.PORT}`));
  initRealtime(server);
  startMessagingWorker();

  const shutdown = (signal: string) => {
    logger.info({ signal }, 'Shutting down');
    closeRealtime();
    stopMessagingWorker();
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err) => {
  logger.fatal({ err }, 'Failed to start');
  process.exit(1);
});
