import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { env as defaultEnv, type Env } from './config/env.js';
import { healthRouter } from './modules/health/health.routes.js';
import { helloRouter } from './modules/hello/hello.routes.js';
import { logger as defaultLogger } from './shared/logger.js';
import { errorHandler, notFoundHandler } from './shared/middleware/error-handler.js';
import { createRateLimiter } from './shared/middleware/rate-limit.js';
import { createRequestLogger } from './shared/middleware/request-logger.js';
import { docsRouter } from './shared/openapi/docs.routes.js';

export interface AppDependencies {
  config?: Env;
  logger?: Logger;
}

/** Builds the Express application without binding a port, so tests can drive it in-process. */
export function createApp({ config = defaultEnv, logger = defaultLogger }: AppDependencies = {}): Express {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', config.TRUST_PROXY);

  app.use(createRequestLogger(logger));
  app.use(helmet());
  app.use(cors({ origin: config.CORS_ORIGINS }));
  app.use(express.json({ limit: '100kb' }));

  // Registered before the rate limiter so health probes are never throttled.
  app.use(healthRouter);

  app.use(createRateLimiter(config));
  app.use(docsRouter);
  app.use(helloRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
