import rateLimit from 'express-rate-limit';
import { ERROR_CODES } from '../utils/errorCodes.js';
import { env } from '../config/env.js';

/**
 * Build an express-rate-limit v7 middleware emitting our standardized 429 error envelope.
 */
export function createRateLimiter({ windowMs, limit, keyGenerator, skipInTest = true }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator,
    skip: () => skipInTest && env.NODE_ENV === 'test',
    handler: (_req, res) => {
      const retryAfter = Math.ceil(windowMs / 1000);
      res.setHeader('Retry-After', String(retryAfter));
      return res.status(429).json({
        success: false,
        error: {
          code: ERROR_CODES.RATE_LIMITED,
          message: 'Rate limit exceeded. Hold position.',
          details: { retryAfter },
        },
      });
    },
  });
}
