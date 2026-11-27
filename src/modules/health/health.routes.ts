import { Router } from 'express';
import { CONSTANTS } from '../../shared/constants.js';
import { registry } from '../../shared/openapi/registry.js';
import { HealthResponseSchema, type HealthResponse } from './health.schemas.js';

export const healthRouter = Router();

healthRouter.get(CONSTANTS.ROUTE_HEALTH, (_req, res) => {
  const body: HealthResponse = { status: 'ok', uptime: process.uptime() };
  res.set('Cache-Control', 'no-store').json(body);
});

registry.registerPath({
  method: 'get',
  path: CONSTANTS.ROUTE_HEALTH,
  tags: ['Health'],
  summary: 'Liveness check',
  responses: {
    [CONSTANTS.HTTP_STATUS_OK]: {
      description: 'Service is up',
      content: { 'application/json': { schema: HealthResponseSchema } },
    },
  },
});
