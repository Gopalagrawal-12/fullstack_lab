import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { loadEnv } from '../../src/config/env.js';
import { CONSTANTS } from '../../src/config/constants.js';
import { createBaseApp } from '../../src/app.js';

describe('P0 Scaffold & Boot Config', () => {
  it('validates env with Zod and rejects invalid production secrets', () => {
    const valid = loadEnv({ PORT: '4500', CLIENT_URL: 'http://a.com, http://b.com' });
    expect(valid.PORT).toBe(4500);
    expect(valid.allowedOrigins).toEqual(['http://a.com', 'http://b.com']);
    expect(() =>
      loadEnv({ NODE_ENV: 'production', JWT_ACCESS_SECRET: 'dev_short' })
    ).toThrow(/Invalid environment|Production boot blocked/);
  });

  it('serves /api/v1/health and /api/v1/ready according to readinessCheck', async () => {
    let ready = false;
    const app = createBaseApp({ readinessCheck: () => ready });

    const h = await request(app).get('/api/v1/health');
    expect(h.status).toBe(200);
    expect(h.body.success).toBe(true);

    const r1 = await request(app).get('/api/v1/ready');
    expect(r1.status).toBe(503);

    ready = true;
    const r2 = await request(app).get('/api/v1/ready');
    expect(r2.status).toBe(200);
    expect(CONSTANTS.MAX_ROOM_SIZE).toBe(8);
  });
});
