import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { env } from '../../config/env.js';
import { HealthResponseSchema } from './health.schemas.js';

describe('GET /health', () => {
  it('reports status ok with uptime', async () => {
    const res = await request(createApp()).get('/health').expect(200).expect('Cache-Control', 'no-store');

    expect(HealthResponseSchema.parse(res.body).status).toBe('ok');
  });

  it('is exempt from rate limiting', async () => {
    const app = createApp({ config: { ...env, RATE_LIMIT_MAX: 1 } });

    for (let i = 0; i < 3; i++) {
      await request(app).get('/health').expect(200);
    }
  });
});
