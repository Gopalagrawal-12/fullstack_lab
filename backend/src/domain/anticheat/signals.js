import { CONSTANTS } from '../../config/constants.js';

/**
 * Pure anti-cheat signal evaluators.
 */

export function detectCoarseTimer(keys, cfg = CONSTANTS) {
  if (!keys || keys.length < 10) return false;
  let multiples = 0;
  for (const ev of keys) {
    if (Math.round(ev.t) % 100 === 0) multiples += 1;
  }
  return multiples / keys.length >= cfg.COARSE_TIMER_RATIO;
}

export function detectSpeedCeiling(keys, result, cfg = CONSTANTS) {
  if (result.netWpm > cfg.SPEED_CEILING_WPM) {
    return { hit: true, reason: 'SPEED_CEILING', peakWindowWpm: result.netWpm };
  }

  // 2-second sliding window > 300 WPM (> 50 correct chars in 2s), guarded by >= 20 keys
  const charKeys = keys.filter((k) => k.k !== 'Backspace');
  let maxWindowWpm = 0;
  let left = 0;
  for (let right = 0; right < charKeys.length; right += 1) {
    while (charKeys[right].t - charKeys[left].t > 2000) left += 1;
    const count = right - left + 1;
    if (count >= cfg.WINDOW_CEILING_MIN_KEYS) {
      const span = Math.max(500, charKeys[right].t - charKeys[left].t);
      const winWpm = (count / 5) / (span / 60_000);
      if (winWpm > maxWindowWpm) maxWindowWpm = winWpm;
      if (count > 50 || winWpm > cfg.WINDOW_CEILING_WPM) {
        return { hit: true, reason: 'SPEED_CEILING', peakWindowWpm: winWpm };
      }
    }
  }
  return { hit: false, peakWindowWpm: maxWindowWpm };
}

export function detectLowVariance(keys, coarseTimer, cfg = CONSTANTS) {
  if (coarseTimer) return { hit: false, stdMs: null, skipped: 'COARSE_TIMER' };
  const intervals = [];
  for (let i = 1; i < keys.length; i += 1) {
    const gap = keys[i].t - keys[i - 1].t;
    // Exclude Backspace correction pauses > 1s per spec
    if ((keys[i].k === 'Backspace' || keys[i - 1].k === 'Backspace') && gap > 1000) continue;
    intervals.push(Math.max(0, gap));
  }
  if (intervals.length < cfg.LOW_VARIANCE_MIN_KEYS) {
    return { hit: false, stdMs: null };
  }
  const mean = intervals.reduce((a, b) => a + b, 0) / intervals.length;
  const variance = intervals.reduce((acc, v) => acc + (v - mean) ** 2, 0) / intervals.length;
  const stdMs = Math.sqrt(variance);
  return { hit: stdMs < cfg.LOW_VARIANCE_STD_MS, stdMs };
}

export function detectPaste(keys, signals, coarseTimer, cfg = CONSTANTS) {
  if ((signals || []).some((s) => s.type === 'paste')) {
    return { hit: true, source: 'CLIENT_SIGNAL' };
  }
  if (coarseTimer) return { hit: false, skipped: 'COARSE_TIMER' };

  const counts = new Map();
  for (const ev of keys) {
    if (ev.k === 'Backspace') continue;
    const c = (counts.get(ev.t) || 0) + 1;
    if (c > cfg.PASTE_IDENTICAL_TS_COUNT) {
      return { hit: true, source: 'IDENTICAL_TIMESTAMPS', count: c };
    }
    counts.set(ev.t, c);
  }
  return { hit: false };
}

export function detectBlurProgress(keys, signals) {
  const blurWindows = [];
  let blurStart = null;
  for (const sig of [...(signals || [])].sort((a, b) => a.t - b.t)) {
    if (sig.type === 'blur' && blurStart === null) blurStart = sig.t;
    else if (sig.type === 'focus' && blurStart !== null) {
      blurWindows.push([blurStart, sig.t]);
      blurStart = null;
    }
  }
  if (blurStart !== null) blurWindows.push([blurStart, Infinity]);
  if (blurWindows.length === 0) return { hit: false, keysWhileBlurred: 0 };

  let keysWhileBlurred = 0;
  for (const ev of keys) {
    if (ev.k === 'Backspace') continue;
    if (blurWindows.some(([from, to]) => ev.t > from && ev.t < to)) {
      keysWhileBlurred += 1;
    }
  }
  return { hit: keysWhileBlurred > 0, keysWhileBlurred };
}
