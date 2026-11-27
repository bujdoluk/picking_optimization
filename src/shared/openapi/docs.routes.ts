import { OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi';
import { Router } from 'express';
import swaggerUi from 'swagger-ui-express';
import { ROUTES } from '../constants.js';
import { registry } from './registry.js';

export function createDocsRouter(): Router {
  const document = new OpenApiGeneratorV31(registry.definitions).generateDocument({
    openapi: '3.1.0',
    info: {
      title: 'Picking Optimization API',
      version: '1.0.0',
      description: 'Warehouse picking optimization API',
    },
  });

  const router = Router();
  router.get(ROUTES.OPENAPI_JSON, (_req, res) => {
    res.json(document);
  });
  router.use(ROUTES.DOCS, swaggerUi.serve, swaggerUi.setup(document));
  return router;
}
