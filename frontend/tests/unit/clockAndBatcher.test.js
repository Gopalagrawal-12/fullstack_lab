import { describe, expect, it, vi } from 'vitest';
import { KeystrokeBatcher } from '../../src/engine/batcher.js';
import { computeClockOffsetFromSamples } from '../../src/hooks/useClockSync.js';

describe('F3 Batcher & Clock Sync', () => {
  it('splits > 60 keys, increments monotonic seq, and resends unacked batches on reconnect', async () => {
    const sent = [];
    const batcher = new KeystrokeBatcher(async (batch) => {
      sent.push(batch);
      return { ackSeq: batch.seq === 0 ? 0 : undefined };
    });

    for (let i = 0; i < 125; i += 1) {
      batcher.enqueue('a', i * 10);
    }
    const dispatched = batcher.flush(true, 1000);
    expect(dispatched.length).toBe(3);
    expect(dispatched[0].keys.length).toBe(60);
    expect(dispatched[1].keys.length).toBe(60);
    expect(dispatched[2].keys.length).toBe(5);
    expect(dispatched[2].final).toBe(true);
    expect(dispatched.map((b) => b.seq)).toEqual([0, 1, 2]);

    await Promise.resolve();
    // Batch 0 acked; batches 1 and 2 remain unacked
    expect(batcher.unacked.map((b) => b.seq)).toEqual([1, 2]);

    const resentCount = batcher.resendUnacked(1);
    expect(resentCount).toBe(1); // Only seq 2 left unacked
  });

  it('caps flush bursts at 10 batches per second when not final', () => {
    const sendFn = vi.fn(async () => {});
    const batcher = new KeystrokeBatcher(sendFn, { maxKeys: 2, maxPerSec: 10 });
    for (let i = 0; i < 30; i += 1) batcher.enqueue('x', i);
    const dispatched = batcher.flush(false, 5000);
    expect(dispatched.length).toBe(10);
    expect(batcher.buffer.length).toBe(10);
  });

  it('computes accurate clock offset despite 5-minute wrong local clock and rejects RTT outliers', () => {
    const fiveMinMs = 300_000; // Local clock is 5 minutes behind server
    const samples = [
      { rtt: 22, offset: fiveMinMs + 2 },
      { rtt: 24, offset: fiveMinMs - 1 },
      { rtt: 20, offset: fiveMinMs },
      { rtt: 26, offset: fiveMinMs + 1 },
      { rtt: 450, offset: fiveMinMs + 220 }, // > 2x median RTT outlier
    ];

    const res = computeClockOffsetFromSamples(samples);
    expect(res.kept).toBe(4);
    expect(res.rtt).toBe(24);
    expect(Math.abs(res.offset - fiveMinMs)).toBeLessThanOrEqual(2);
  });
});
