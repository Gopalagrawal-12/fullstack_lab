import express from 'express';
import { z } from 'zod';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validate } from '../middlewares/validate.js';
import { requireRole } from '../middlewares/requireRole.js';
import { createRateLimiter } from '../middlewares/rateLimit.js';

const listQuery = z.object({
  mode: z.string().trim().optional(),
  difficulty: z.enum(['EASY', 'MEDIUM', 'HARD', '']).optional(),
  search: z.string().trim().max(80).optional(),
  page: z.string().optional(),
  limit: z.string().optional(),
  sort: z.string().optional(),
  order: z.string().optional(),
});

const submitBody = z.object({
  mode: z.string().trim(),
  title: z.string().trim().max(80).optional(),
  source: z.string().trim().max(80).optional(),
  body: z.string().min(1).max(600),
});

export function createTextRouter({ textController, authMiddleware }) {
  const router = express.Router();
  const submitLimiter = createRateLimiter({
    windowMs: 60_000,
    limit: 10,
    keyGenerator: (req) => req.user?.id || req.ip,
  });

  router.get('/', validate({ query: listQuery }), asyncHandler(textController.list));

  router.post(
    '/',
    authMiddleware.requireAuth,
    requireRole(['RACER']),
    submitLimiter,
    validate({ body: submitBody }),
    asyncHandler(textController.submit)
  );

  router.get(
    '/mine',
    authMiddleware.requireAuth,
    requireRole(['RACER']),
    asyncHandler(textController.mine)
  );

  return router;
}
