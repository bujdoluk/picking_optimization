import { OpenAPIRegistry, type ResponseConfig } from '@asteasolutions/zod-to-openapi';
import { ErrorResponseSchema } from '../errors.js';

export const registry = new OpenAPIRegistry();

export const errorResponse = (description: string): ResponseConfig => ({
  description,
  content: { 'application/json': { schema: ErrorResponseSchema } },
});
