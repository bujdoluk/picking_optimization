import { Router } from 'express';
import { CONSTANTS } from '../../shared/constants.js';
import { errorResponse, registry } from '../../shared/openapi/registry.js';
import { createOptimizePickingRequestSchema, OptimizePickingResponseSchema } from './picking.schemas.js';
import type { PickingService } from './picking.service.js';

export function createPickingRouter(options: { service: PickingService; maxProducts: number }): Router {
  const requestSchema = createOptimizePickingRequestSchema(options.maxProducts);
  registry.registerPath({
    method: 'post',
    path: CONSTANTS.ROUTE_PICKING_OPTIMIZE,
    tags: ['Picking'],
    summary: 'Optimize the picking route for an order',
    description:
      'Fetches warehouse positions of the ordered products and returns the shortest route (3D Euclidean distance, '
      + 'no return to start) that picks one unit of each product. If any product cannot be picked, the whole order '
      + 'is rejected.',
    request: {
      body: {
        required: true,
        content: { 'application/json': { schema: requestSchema } },
      },
    },
    responses: {
      [CONSTANTS.HTTP_STATUS_OK]: {
        description: 'Optimized picking route',
        content: { 'application/json': { schema: OptimizePickingResponseSchema } },
      },
      [CONSTANTS.HTTP_STATUS_BAD_REQUEST]: errorResponse('Invalid request (validation error or malformed JSON)'),
      [CONSTANTS.HTTP_STATUS_UNPROCESSABLE_CONTENT]: errorResponse('Some products are not found or out of stock (listed in the message)'),
      [CONSTANTS.HTTP_STATUS_TOO_MANY_REQUESTS]: errorResponse('Rate limit exceeded (returned by the reverse proxy)'),
      [CONSTANTS.HTTP_STATUS_BAD_GATEWAY]: errorResponse('Warehouse API unavailable for at least one ordered product'),
      [CONSTANTS.HTTP_STATUS_SERVICE_UNAVAILABLE]: errorResponse('No API instance available (returned by the reverse proxy)'),
      [CONSTANTS.HTTP_STATUS_GATEWAY_TIMEOUT]: errorResponse('Warehouse API timed out for every failed lookup'),
    },
  });

  const router = Router();

  router.post(CONSTANTS.ROUTE_PICKING_OPTIMIZE, async (req, res) => {
    const order = requestSchema.parse(req.body);
    res.json(await options.service.optimize(order));
  });

  return router;
}
