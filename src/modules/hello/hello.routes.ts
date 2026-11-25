import { Router } from 'express';
import { errorResponse, registry } from '../../shared/openapi/registry.js';
import { HelloResponseSchema, type HelloResponse } from './hello.schemas.js';

export const helloRouter = Router();

helloRouter.get('/', (_req, res) => {
  const body: HelloResponse = { message: 'Hello World' };
  res.json(body);
});

registry.registerPath({
  method: 'get',
  path: '/',
  tags: ['Hello'],
  summary: 'Hello World',
  responses: {
    200: {
      description: 'Greeting',
      content: { 'application/json': { schema: HelloResponseSchema } },
    },
    429: errorResponse('Rate limit exceeded'),
    500: errorResponse('Unexpected server error'),
  },
});
