import { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';
import { ErrorResponseSchema } from '../errors.js';

/**
 * Single registry that every feature module registers its routes and schemas into.
 * The OpenAPI document is generated from it, so docs always match the zod schemas
 * that the code validates against.
 */
export const registry = new OpenAPIRegistry();

export const errorResponse = (description: string) => ({
  description,
  content: { 'application/json': { schema: ErrorResponseSchema } },
});
