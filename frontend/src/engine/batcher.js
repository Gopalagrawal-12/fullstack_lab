import { config } from '../config.js';

/**
 * Keystroke batcher matching spec:
 * - Buffers { k, t } events
 * - Flushes every 200 ms (or immediately on finish)
 * - Max 60 keys per batch (splits larger queues)
 * - Monotonic seq starting at 0, never reused
 * - Retains sent batches in an unacked ring until acknowledged by server seq
 * - Respects max 10 batches/s rate cap
 */
export class KeystrokeBatcher {
  /**
   * @param {(batch: { seq: number, keys: Array<{ k: string, t: number }>, final?: boolean }) => Promise<{ ackSeq?: number } | void>} sendFn
   * @param {{ intervalMs?: number, maxKeys?: number, maxPerSec?: number }} [opts]
   */
  constructor(sendFn, opts = {}) {
    this.sendFn = sendFn;
    this.intervalMs = opts.intervalMs ?? config.typing.batchIntervalMs;
    this.maxKeys = opts.maxKeys ?? config.typing.maxBatchKeys;
    this.maxPerSec = opts.maxPerSec ?? config.typing.maxBatchesPerSec;

    /** @type {Array<{ k: string, t: number }>} */
    this.buffer = [];
    /** @type {Array<{ seq: number, keys: Array<{ k: string, t: number }>, final?: boolean }>} */
    this.unacked = [];
    this.nextSeq = 0;
    this.lastAckSeq = -1;
    /** @type {number[]} */
    this.recentSendTimes = [];
    this.timer = null;
  }

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => {
      this.flush(false);
    }, this.intervalMs);
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  enqueue(k, t) {
    this.buffer.push({ k, t: Math.round(t) });
  }

  acknowledge(ackSeq) {
    if (typeof ackSeq !== 'number' || ackSeq < 0) return;
    if (ackSeq > this.lastAckSeq) this.lastAckSeq = ackSeq;
    this.unacked = this.unacked.filter((b) => b.seq > this.lastAckSeq);
  }

  _canSendNow(now) {
    this.recentSendTimes = this.recentSendTimes.filter((ts) => now - ts < 1000);
    return this.recentSendTimes.length < this.maxPerSec;
  }

  /**
   * Flush buffered keys into 1 or more batches (<= 60 keys each).
   * @param {boolean} isFinal
   * @param {number} [nowOverride]
   */
  flush(isFinal = false, nowOverride) {
    const now = nowOverride ?? performance.now();
    if (this.buffer.length === 0) return [];

    const dispatched = [];
    while (this.buffer.length > 0) {
      if (!isFinal && !this._canSendNow(now)) break;
      const chunk = this.buffer.splice(0, this.maxKeys);
      const batch = {
        seq: this.nextSeq++,
        keys: chunk,
        ...(isFinal && this.buffer.length === 0 ? { final: true } : {}),
      };
      this.unacked.push(batch);
      this.recentSendTimes.push(now);
      dispatched.push(batch);
      Promise.resolve(this.sendFn(batch))
        .then((res) => {
          if (res && typeof res.ackSeq === 'number') {
            this.acknowledge(res.ackSeq);
          }
        })
        .catch(() => {
          // Stays in unacked ring for reconnect resend
        });
    }
    return dispatched;
  }

  /**
   * Re-send all unacknowledged batches after socket reconnect.
   * @param {number} [authoritativeSeq]
   */
  resendUnacked(authoritativeSeq) {
    if (typeof authoritativeSeq === 'number') {
      this.acknowledge(authoritativeSeq);
    }
    for (const batch of this.unacked) {
      Promise.resolve(this.sendFn(batch)).catch(() => {});
    }
    return this.unacked.length;
  }
}
