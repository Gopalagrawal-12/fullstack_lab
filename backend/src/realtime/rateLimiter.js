import { CONSTANTS } from '../config/constants.js';

/**
 * Per-socket token bucket rate limiter (10 batches/s, max capacity 10).
 */
export function createSocketRateLimiter({
  maxPerSec = CONSTANTS.MAX_BATCHES_PER_SEC,
  nowFn = () => Date.now(),
} = {}) {
  /** @type {Map<string, { tokens: number, lastRefill: number, strikes: number }>} */
  const buckets = new Map();

  return {
    consume(socketId) {
      const now = nowFn();
      let b = buckets.get(socketId);
      if (!b) {
        b = { tokens: maxPerSec, lastRefill: now, strikes: 0 };
        buckets.set(socketId, b);
      }

      const elapsedSec = Math.max(0, (now - b.lastRefill) / 1000);
      b.tokens = Math.min(maxPerSec, b.tokens + elapsedSec * maxPerSec);
      b.lastRefill = now;

      if (b.tokens >= 1) {
        b.tokens -= 1;
        return { allowed: true, strikes: b.strikes };
      }

      b.strikes += 1;
      return { allowed: false, strikes: b.strikes };
    },

    recordStrike(socketId) {
      const b = buckets.get(socketId) || { tokens: maxPerSec, lastRefill: nowFn(), strikes: 0 };
      b.strikes += 1;
      buckets.set(socketId, b);
      return b.strikes;
    },

    remove(socketId) {
      buckets.delete(socketId);
    },
  };
}
