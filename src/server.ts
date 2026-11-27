import { createServer } from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { createContainer } from './container.js';
import { logger } from './shared/logger.js';
import { LOG_MESSAGES } from './shared/messages.js';

const container = createContainer(env, logger);
const app = createApp({ pickingService: container.pickingService, config: env, logger });
const server = createServer(app);

server.on('error', (err) => {
  logger.fatal({ err }, LOG_MESSAGES.serverError);
  process.exit(1);
});

server.listen(env.PORT, env.HOST, () => {
  logger.info({ host: env.HOST, port: env.PORT, env: env.NODE_ENV }, LOG_MESSAGES.serverListening);
  warnIfRunningWithoutProxy();
});

function warnIfRunningWithoutProxy(): void {
  if (env.NODE_ENV === 'production' && env.TRUST_PROXY === false) {
    logger.warn(LOG_MESSAGES.runningWithoutProxy);
  }
}

let shuttingDown = false;

async function shutdown(signal: NodeJS.Signals): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, LOG_MESSAGES.shuttingDown);
  forceExitAfterTimeout();

  try {
    await closeServer();
    logger.info(LOG_MESSAGES.serverClosed);
  } catch (err) {
    logger.error({ err }, LOG_MESSAGES.serverCloseFailed);
    process.exit(1);
  }

  try {
    await container.close();
    process.exit(0);
  } catch (err) {
    logger.error({ err }, LOG_MESSAGES.resourceReleaseFailed);
    process.exit(1);
  }
}

function closeServer(): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((err) => {
      if (err) reject(err);
      else resolve();
    });
    server.closeIdleConnections();
  });
}

function forceExitAfterTimeout(): void {
  setTimeout(() => {
    logger.error({ timeoutMs: env.SHUTDOWN_TIMEOUT_MS }, LOG_MESSAGES.shutdownTimedOut);
    process.exit(1);
  }, env.SHUTDOWN_TIMEOUT_MS).unref();
}

process.on('SIGTERM', (signal) => void shutdown(signal));
process.on('SIGINT', (signal) => void shutdown(signal));

process.on('unhandledRejection', (reason) => {
  logger.fatal({ err: reason }, LOG_MESSAGES.unhandledRejection);
  process.exit(1);
});

process.on('uncaughtException', (err) => {
  logger.fatal({ err }, LOG_MESSAGES.uncaughtException);
  process.exit(1);
});
