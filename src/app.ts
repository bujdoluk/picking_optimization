import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';
import type { Env } from './config/env.js';
import { healthRouter } from './modules/health/health.routes.js';
import { createPickingRouter } from './modules/picking/picking.routes.js';
import type { PickingService } from './modules/picking/picking.service.js';
import { HTTP_SERVER } from './shared/constants.js';
import { errorHandler, notFoundHandler } from './shared/middleware/error-handler.js';
import { createRequestLogger } from './shared/middleware/request-logger.js';
import { createDocsRouter } from './shared/openapi/docs.routes.js';

export interface AppDependencies {
  pickingService: PickingService;
  config: Env;
  logger: Logger;
}

export function createApp({ pickingService, config, logger }: AppDependencies): Express {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', config.TRUST_PROXY);

  app.use(createRequestLogger(logger));
  app.use(helmet());
  app.use(cors({ origin: config.CORS_ORIGINS }));
  app.use(express.json({ limit: HTTP_SERVER.BODY_LIMIT }));

  app.use(healthRouter);
  app.use(createPickingRouter({ service: pickingService, maxProducts: config.MAX_PRODUCTS_PER_ORDER }));
  app.use(createDocsRouter());

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
