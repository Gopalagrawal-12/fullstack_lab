import crypto from 'node:crypto';
import { logger } from '../utils/logger.js';

/**
 * Attach a deterministic per-request correlation ID and child Pino logger.
 */
export function requestIdMiddleware(req, res, next) {
  const id = req.headers['x-request-id'] ? String(req.headers['x-request-id']).slice(0, 64) : crypto.randomUUID();
  req.id = id;
  req.log = logger.child({ requestId: id });
  res.setHeader('X-Request-Id', id);
  next();
}
