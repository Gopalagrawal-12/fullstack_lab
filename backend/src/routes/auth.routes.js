import express from 'express';
import { z } from 'zod';
import { CONSTANTS } from '../config/constants.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validate } from '../middlewares/validate.js';
import { createRateLimiter } from '../middlewares/rateLimit.js';
import { requireRole } from '../middlewares/requireRole.js';

const registerBody = z.object({
  username: z.string().trim().regex(CONSTANTS.NICKNAME_REGEX, '3-16 chars [A-Za-z0-9_ -].'),
  email: z.string().trim().email().max(160),
  password: z.string().min(8).max(128),
});

const loginBody = z.object({
  email: z.string().trim().email().max(160),
  password: z.string().min(1).max(128),
});

const guestBody = z.object({
  nickname: z.string().trim().regex(CONSTANTS.NICKNAME_REGEX, '3-16 chars [A-Za-z0-9_ -].'),
});

const claimBody = z.object({
  claimToken: z.string().min(10).max(2048),
});

export function createAuthRouter({ authController, authMiddleware }) {
  const router = express.Router();

  const authIpLimiter = createRateLimiter({ windowMs: 60_000, limit: 30 });
  const loginAccountLimiter = createRateLimiter({
    windowMs: 60_000,
    limit: 10,
    keyGenerator: (req) => `${req.ip}:${String(req.body?.email || '').toLowerCase()}`,
  });

  router.post(
    '/register',
    authIpLimiter,
    validate({ body: registerBody }),
    asyncHandler(authController.register)
  );
  router.post(
    '/login',
    authIpLimiter,
    loginAccountLimiter,
    validate({ body: loginBody }),
    asyncHandler(authController.login)
  );
  router.post(
    '/guest',
    authIpLimiter,
    validate({ body: guestBody }),
    asyncHandler(authController.guest)
  );
  router.post('/refresh', authIpLimiter, asyncHandler(authController.refresh));
  router.post('/logout', asyncHandler(authController.logout));
  router.get('/me', authMiddleware.requireAuth, asyncHandler(authController.me));
  router.post(
    '/claim',
    authMiddleware.requireAuth,
    requireRole(['RACER']),
    validate({ body: claimBody }),
    asyncHandler(authController.claim)
  );

  return router;
}
