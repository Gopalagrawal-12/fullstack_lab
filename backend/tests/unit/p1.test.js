import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { z } from 'zod';
import { createBaseApp } from '../../src/app.js';
import { validate } from '../../src/middlewares/validate.js';
import { createRateLimiter } from '../../src/middlewares/rateLimit.js';
import { asyncHandler } from '../../src/utils/asyncHandler.js';
import { parsePagination, sendOk } from '../../src/utils/response.js';
import { AppError } from '../../src/utils/AppError.js';
import { ERROR_CODES } from '../../src/utils/errorCodes.js';

describe('P1 Foundations: Errors, Validation, Security & Pagination', () => {
  it('validates Zod payloads, strips unknown fields, and formats VALIDATION_ERROR cleanly', async () => {
    const app = createBaseApp({
      mountRoutes: (a) => {
        a.post(
          '/api/v1/test-validate',
          validate({
            body: z.object({ name: z.string().trim().min(3) }),
          }),
          (req, res) => sendOk(res, req.body)
        );
        a.get(
          '/api/v1/test-boom',
          asyncHandler(async () => {
            throw new Error('sensitive db password leak');
          })
        );
      },
    });

    const ok = await request(app)
      .post('/api/v1/test-validate')
      .send({ name: '  Neha  ', extraMaliciousField: 'drop' });
    expect(ok.status).toBe(200);
    expect(ok.body.data).toEqual({ name: 'Neha' });
    expect(ok.headers['x-request-id']).toBeTruthy();

    const bad = await request(app).post('/api/v1/test-validate').send({ name: 'a' });
    expect(bad.status).toBe(400);
    expect(bad.body.success).toBe(false);
    expect(bad.body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
    expect(bad.body.error.details.name).toBeTruthy();

    const boom = await request(app).get('/api/v1/test-boom');
    expect(boom.status).toBe(500);
    expect(boom.body.error.code).toBe(ERROR_CODES.UNKNOWN);
    expect(JSON.stringify(boom.body)).not.toContain('sensitive db password leak');
  });

  it('enforces pagination bounds (max 100) and sort field whitelist', () => {
    const p = parsePagination({ page: '2', limit: '999', sort: 'netWpm', order: 'asc' }, [
      'createdAt',
      'netWpm',
    ]);
    expect(p).toEqual({ page: 2, limit: 100, skip: 100, sortField: 'netWpm', sortOrder: 1 });

    expect(() =>
      parsePagination({ sort: '$where' }, ['createdAt', 'netWpm'])
    ).toThrow(AppError);
  });

  it('enforces rate limiter 429 shape when active', async () => {
    const limiter = createRateLimiter({ windowMs: 60_000, limit: 2, skipInTest: false });
    const app = createBaseApp({
      mountRoutes: (a) => {
        a.get('/api/v1/limited', limiter, (_req, res) => sendOk(res, { ok: true }));
      },
    });

    expect((await request(app).get('/api/v1/limited')).status).toBe(200);
    expect((await request(app).get('/api/v1/limited')).status).toBe(200);
    const blocked = await request(app).get('/api/v1/limited');
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe(ERROR_CODES.RATE_LIMITED);
  });
});
