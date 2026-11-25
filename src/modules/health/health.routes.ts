import { Router } from 'express';
import { registry } from '../../shared/openapi/registry.js';
import { HealthResponseSchema, type HealthResponse } from './health.schemas.js';

export const healthRouter = Router();

/** Liveness probe used by Docker HEALTHCHECK and orchestrators. Exempt from rate limiting. */
healthRouter.get('/health', (_req, res) => {
  const body: HealthResponse = { status: 'ok', uptime: process.uptime() };
  res.set('Cache-Control', 'no-store').json(body);
});

registry.registerPath({
  method: 'get',
  path: '/health',
  tags: ['Health'],
  summary: 'Liveness check',
  responses: {
    200: {
      description: 'Service is up',
      content: { 'application/json': { schema: HealthResponseSchema } },
    },
  },
});
