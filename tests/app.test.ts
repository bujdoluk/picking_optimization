import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { ErrorResponseSchema } from '../src/shared/errors.js';

describe('application middleware', () => {
  const app = createApp();

  it('returns a structured 404 for unknown routes', async () => {
    const res = await request(app).get('/does-not-exist').expect(404);

    const body = ErrorResponseSchema.parse(res.body);
    expect(body.error.code).toBe('NOT_FOUND');
    expect(body.error.requestId).toBe(res.headers['x-request-id']);
  });

  it('returns 400 INVALID_JSON for malformed request bodies', async () => {
    const res = await request(app)
      .post('/')
      .set('Content-Type', 'application/json')
      .send('{"broken":')
      .expect(400);

    expect(ErrorResponseSchema.parse(res.body).error.code).toBe('INVALID_JSON');
  });

  it('sets security headers and hides the framework', async () => {
    const res = await request(app).get('/');

    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toBeDefined();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('generates a request ID, or propagates a valid incoming one', async () => {
    const generated = await request(app).get('/');
    expect(generated.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);

    const propagated = await request(app).get('/').set('X-Request-Id', 'abc-123');
    expect(propagated.headers['x-request-id']).toBe('abc-123');
  });

  it('only allows configured CORS origins', async () => {
    const restricted = createApp({ config: { ...env, CORS_ORIGINS: ['https://allowed.example'] } });

    const allowed = await request(restricted).get('/').set('Origin', 'https://allowed.example');
    expect(allowed.headers['access-control-allow-origin']).toBe('https://allowed.example');

    const denied = await request(restricted).get('/').set('Origin', 'https://evil.example');
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('rate limits requests with a structured 429', async () => {
    const limited = createApp({ config: { ...env, RATE_LIMIT_MAX: 2 } });

    await request(limited).get('/').expect(200);
    await request(limited).get('/').expect(200);
    const res = await request(limited).get('/').expect(429);

    expect(ErrorResponseSchema.parse(res.body).error.code).toBe('TOO_MANY_REQUESTS');
    expect(res.headers.ratelimit).toBeDefined();
  });
});

describe('API documentation', () => {
  const app = createApp();

  it('serves an OpenAPI 3.1 document generated from the zod schemas', async () => {
    const res = await request(app).get('/openapi.json').expect(200);
    const doc = res.body as { openapi: string; paths: object; components: { schemas: object } };

    expect(doc.openapi).toBe('3.1.0');
    expect(Object.keys(doc.paths)).toEqual(expect.arrayContaining(['/', '/health']));
    expect(doc.components.schemas).toHaveProperty('HelloResponse');
  });

  it('serves Swagger UI', async () => {
    const res = await request(app).get('/docs/').expect(200);

    expect(res.text).toContain('swagger-ui');
  });
});
