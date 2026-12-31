import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { env, isProduction } from './config/env.js';
import { logger } from './config/logger.js';
import { prepareDemo } from './modules/demo/demoReset.js';
import { checkDemoSetup } from './modules/demo/demo.service.js';
import { startMessagingWorker, stopMessagingWorker } from './modules/messaging/messaging.service.js';
import { closeRealtime, initRealtime } from './realtime/realtime.js';

async function main() {
  if (isProduction && env.TRUST_PROXY === 0) {
    // Behind a proxy every visitor would share its IP: one person's failed sign-ins
    // would then block sign-in for everyone, and the activity log would show the proxy.
    logger.warn('TRUST_PROXY is 0: set it to the number of proxies in front of the API (usually 1) when deployed behind one');
  }
  await connectDatabase(env.MONGODB_URI);
  await prepareDemo();
  await checkDemoSetup();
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
