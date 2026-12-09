import express from 'express';
import { z } from 'zod';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validate } from '../middlewares/validate.js';
import { requireRole } from '../middlewares/requireRole.js';
import { createRateLimiter } from '../middlewares/rateLimit.js';

const createBody = z.object({
  mode: z.string().trim().default('QUOTES'),
  difficulty: z.enum(['ANY', 'EASY', 'MEDIUM', 'HARD']).default('ANY'),
  maxPlayers: z.coerce.number().int().min(2).max(8).default(4),
  isPrivate: z.boolean().optional(),
});

const codeParams = z.object({
  code: z.string().trim().min(4).max(12),
});

export function createRoomRouter({ roomController, authMiddleware }) {
  const router = express.Router();
  const roomCreateLimiter = createRateLimiter({
    windowMs: 60_000,
    limit: 15,
    keyGenerator: (req) => req.user?.id || req.ip,
  });

  router.post(
    '/',
    authMiddleware.requireAuth,
    requireRole(['RACER']),
    roomCreateLimiter,
    validate({ body: createBody }),
    asyncHandler(roomController.create)
  );

  router.get(
    '/:code',
    authMiddleware.requireAuth,
    validate({ params: codeParams }),
    asyncHandler(roomController.getByCode)
  );

  return router;
}
