import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { createLogger } from './logger.js';

const env = loadEnv();
const logger = createLogger(env);
const app = createApp(env, logger);

// HTTP starts right away; the database connects in the background with retries.
app.httpServer.listen(env.PORT, () => {
  logger.info({ port: env.PORT }, 'Server listening');
});
app.start();

let shuttingDown = false;

async function shutdown(signal: NodeJS.Signals): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, 'Shutting down');
  try {
    await app.close();
    process.exit(0);
  } catch (error: unknown) {
    logger.error({ err: error }, 'Error during shutdown');
    process.exit(1);
  }
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void shutdown(signal));
}
