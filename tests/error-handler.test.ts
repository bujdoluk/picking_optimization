import express, { type Express } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { ErrorResponseSchema, type ErrorResponse } from '../src/shared/errors.js';
import { errorHandler } from '../src/shared/middleware/error-handler.js';
import { createRequestLogger } from '../src/shared/middleware/request-logger.js';
import { silentLogger } from './helpers.js';

function appThrowing(error: unknown): Express {
  const app = express();
  app.use(createRequestLogger(silentLogger));
  app.get('/boom', () => {
    throw error;
  });
  app.use(errorHandler);
  return app;
}

async function errorBody(error: unknown, expectedStatus: number): Promise<ErrorResponse['error']> {
  const res = await request(appThrowing(error)).get('/boom').expect(expectedStatus);
  return ErrorResponseSchema.parse(res.body).error;
}

describe('error handler: client HTTP errors', () => {
  it('passes through a string message of an exposed 4xx error', async () => {
    const body = await errorBody({ status: 415, message: 'unsupported charset', expose: true }, 415);

    expect(body.code).toBe('BAD_REQUEST');
    expect(body.message).toBe('unsupported charset');
  });

  it('maps body-parser size errors to PAYLOAD_TOO_LARGE and keeps the 413 status', async () => {
    const body = await errorBody({ status: 413, message: 'request entity too large', type: 'entity.too.large' }, 413);

    expect(body.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('falls back to the generic message when the message is not a string', async () => {
    const body = await errorBody({ status: 400, message: { leaked: 'internal' } }, 400);

    expect(body.code).toBe('BAD_REQUEST');
    expect(body.message).toBe('Bad request');
  });

  it('hides the message of a non-exposed error', async () => {
    const body = await errorBody({ status: 400, message: 'internal detail', expose: false }, 400);

    expect(body.message).toBe('Bad request');
  });

  it('maps body-parser parse failures to INVALID_JSON and keeps the 4xx status', async () => {
    const body = await errorBody({ status: 400, message: 'Unexpected end of JSON', type: 'entity.parse.failed' }, 400);

    expect(body.code).toBe('INVALID_JSON');
  });

  it('does not map a non-string type to INVALID_JSON', async () => {
    const body = await errorBody({ status: 400, message: 'bad', type: ['entity.parse.failed'] }, 400);

    expect(body.code).toBe('BAD_REQUEST');
  });
});
