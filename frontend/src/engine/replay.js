import { applyKey, createEngine } from './typingEngine.js';
import { computeBreakdown } from './scoring.js';

/**
 * Pure replay evaluator for ReplayPlayer (Result page & Admin InquiryPanel).
 * Produces cumulative state and inter-key interval trace up to any target `cursorMs`.
 */
export function buildReplayTimeline(text, keys, mode = 'QUOTES', stopOnError = true) {
  const sorted = [...(keys || [])].sort((a, b) => (a.t || 0) - (b.t || 0));
  const full = createEngine(text, { mode, stopOnError });
  const events = [];

  for (const ev of sorted) {
    const prevLast = full.lastKeyMs;
    const res = applyKey(full, ev.k, ev.t);
    const interval = prevLast !== null ? Math.max(0, ev.t - prevLast) : 0;
    events.push({
      k: ev.k,
      t: ev.t,
      interval,
      accepted: res.accepted,
      correct: res.correct,
      cursor: full.typed.length,
    });
  }

  const totalDurationMs =
    full.finishT ?? (sorted.length > 0 ? sorted[sorted.length - 1].t : 0);
  const fullBreakdown = computeBreakdown(full, totalDurationMs);

  return {
    events,
    totalDurationMs,
    fullBreakdown,
  };
}

/**
 * Evaluate state at a specific playback timestamp `atMs`.
 */
export function evaluateReplayAt(text, keys, atMs, mode = 'QUOTES', stopOnError = true) {
  const state = createEngine(text, { mode, stopOnError });
  for (const ev of keys || []) {
    if ((ev.t || 0) > atMs) break;
    applyKey(state, ev.k, ev.t);
  }
  return {
    state,
    breakdown: computeBreakdown(state, Math.max(100, atMs)),
  };
}
