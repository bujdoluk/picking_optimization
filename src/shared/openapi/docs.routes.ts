import { OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi';
import { Router, type RequestHandler } from 'express';
import swaggerUi from 'swagger-ui-express';
import { registry } from './registry.js';

type OpenApiDocument = ReturnType<OpenApiGeneratorV31['generateDocument']>;

let cachedDocument: OpenApiDocument | undefined;
let swaggerSetupHandler: RequestHandler | undefined;

/** Generated lazily so every module has registered its routes before the first request. */
export function getOpenApiDocument(): OpenApiDocument {
  cachedDocument ??= new OpenApiGeneratorV31(registry.definitions).generateDocument({
    openapi: '3.1.0',
    info: {
      title: 'Picking Optimization API',
      version: '1.0.0',
      description: 'Warehouse picking optimization API',
    },
  });
  return cachedDocument;
}

export const docsRouter = Router();

docsRouter.get('/openapi.json', (_req, res) => {
  res.json(getOpenApiDocument());
});

const serveSwaggerUi: RequestHandler = (req, res, next) => {
  swaggerSetupHandler ??= swaggerUi.setup(getOpenApiDocument());
  swaggerSetupHandler(req, res, next);
};

docsRouter.use('/docs', swaggerUi.serve, serveSwaggerUi);
