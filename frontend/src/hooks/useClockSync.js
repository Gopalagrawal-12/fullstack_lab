import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Pure clock offset math from RTT samples.
 * Discards samples with rtt > 2x median RTT, then returns median offset.
 * @param {Array<{ rtt: number, offset: number }>} samples
 * @returns {{ offset: number, rtt: number, kept: number }}
 */
export function computeClockOffsetFromSamples(samples) {
  if (!samples || samples.length === 0) {
    return { offset: 0, rtt: 0, kept: 0 };
  }
  const sortedRtts = [...samples].map((s) => s.rtt).sort((a, b) => a - b);
  const medianRtt = sortedRtts[Math.floor(sortedRtts.length / 2)];
  const threshold = Math.max(10, medianRtt * 2);
  const filtered = samples.filter((s) => s.rtt <= threshold);
  const pool = filtered.length > 0 ? filtered : samples;
  const sortedOffsets = pool.map((s) => s.offset).sort((a, b) => a - b);
  const medianOffset = sortedOffsets[Math.floor(sortedOffsets.length / 2)];
  return {
    offset: Math.round(medianOffset),
    rtt: Math.round(medianRtt),
    kept: pool.length,
  };
}

/**
 * Synchronizes local clock against server via 5 `time:ping` probes spaced 120 ms apart.
 * Re-syncs every 60 s and whenever `connected` transitions to true.
 *
 * @param {{
 *   connected: boolean,
 *   sendPing: (t0: number) => Promise<{ serverNow: number, t0?: number }>,
 * }} opts
 */
export function useClockSync({ connected, sendPing }) {
  const offsetRef = useRef(0);
  const [state, setState] = useState({ offset: 0, rtt: 0, drift: 0, ready: false });
  const runningRef = useRef(false);

  const syncOnce = useCallback(async () => {
    if (!connected || runningRef.current) return;
    runningRef.current = true;
    const samples = [];

    try {
      for (let i = 0; i < 5; i += 1) {
        const basePerf = performance.now();
        const t0 = Date.now();
        try {
          const res = await sendPing(t0);
          const rtt = Math.max(0, performance.now() - basePerf);
          const receive = t0 + rtt;
          const serverNowVal = Number(res?.serverNow);
          if (!Number.isNaN(serverNowVal)) {
            const offset = serverNowVal - (t0 + rtt / 2);
            samples.push({ rtt: receive - t0, offset });
          }
        } catch {
          // Skip dropped ping sample
        }
        if (i < 4) {
          await new Promise((r) => setTimeout(r, 120));
        }
      }

      if (samples.length > 0) {
        const prev = offsetRef.current;
        const { offset, rtt } = computeClockOffsetFromSamples(samples);
        offsetRef.current = offset;
        setState({
          offset,
          rtt,
          drift: prev === 0 ? 0 : offset - prev,
          ready: true,
        });
      }
    } finally {
      runningRef.current = false;
    }
  }, [connected, sendPing]);

  useEffect(() => {
    if (!connected) return undefined;
    syncOnce();
    const id = setInterval(syncOnce, 60_000);
    return () => clearInterval(id);
  }, [connected, syncOnce]);

  const serverNow = useCallback(() => Date.now() + offsetRef.current, []);

  return {
    ...state,
    serverNow,
    resync: syncOnce,
  };
}
