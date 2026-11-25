import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { HelloResponseSchema } from './hello.schemas.js';

describe('GET /', () => {
  const app = createApp();

  it('returns Hello World as JSON', async () => {
    const res = await request(app).get('/').expect(200).expect('Content-Type', /application\/json/);

    expect(res.body).toEqual({ message: 'Hello World' });
    expect(HelloResponseSchema.safeParse(res.body).success).toBe(true);
  });
});
