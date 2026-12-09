/**
 * Pure scoring calculations mirroring server SCORING.md and Addendum A3/A4.
 */

/**
 * @typedef {{
 *   grossWpm: number,
 *   netWpm: number,
 *   displayWpm: number,
 *   accuracy: number,
 *   typedChars: number,
 *   totalKeystrokes: number,
 *   correctKeystrokes: number,
 *   errorKeystrokes: number,
 *   uncorrectedErrors: number,
 *   backspaces: number,
 *   finishT: number,
 *   firstKeyMs: number | null,
 *   intervalMeanMs: number,
 *   intervalStdMs: number,
 *   peakWindowWpm: number,
 *   perSecond: number[],
 *   keyStats: Record<string, { presses: number, errors: number }>,
 * }} ScoreBreakdown
 */

function round2(n) {
  return Math.round(n * 100) / 100;
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

/**
 * Compute full score breakdown from an engine state at elapsed time `elapsedMs`.
 * @param {import('./typingEngine.js').EngineState} state
 * @param {number} [elapsedMsOverride]
 * @returns {ScoreBreakdown}
 */
export function computeBreakdown(state, elapsedMsOverride) {
  const finishT = elapsedMsOverride ?? state.finishT ?? state.lastKeyMs ?? 0;
  const effectiveMs = Math.max(100, finishT);
  const minutes = effectiveMs / 60_000;

  const typedChars = state.typed.length;
  let uncorrectedErrors = 0;
  for (let i = 0; i < typedChars; i += 1) {
    if (state.typed[i] !== state.text[i]) {
      uncorrectedErrors += 1;
    }
  }

  const grossRaw = (typedChars / 5) / minutes;
  const netRaw = Math.max(0, grossRaw - uncorrectedErrors / minutes);
  const totalKeystrokes = state.totalKeystrokes;
  const accuracy =
    totalKeystrokes > 0 ? round1((state.correctKeystrokes / totalKeystrokes) * 100) : 100;

  // Interval statistics
  const intervals = state.intervals;
  let intervalMeanMs = 0;
  let intervalStdMs = 0;
  if (intervals.length > 0) {
    const sum = intervals.reduce((a, b) => a + b, 0);
    intervalMeanMs = round2(sum / intervals.length);
    const variance =
      intervals.reduce((acc, v) => acc + (v - intervalMeanMs) ** 2, 0) / intervals.length;
    intervalStdMs = round2(Math.sqrt(variance));
  }

  // Per-second WPM trace (capped safely at 1 hour / 3600s)
  const totalSeconds = Math.min(3600, Math.max(1, Math.ceil(effectiveMs / 1000)));
  const perSecond = [];
  for (let s = 0; s < totalSeconds; s += 1) {
    const charsInSec = state.perSecondBuckets[s] || 0;
    const secDuration =
      s === totalSeconds - 1 && effectiveMs % 1000 !== 0 ? (effectiveMs % 1000) / 1000 : 1;
    const wpmSec = (charsInSec / 5) / (Math.max(0.25, secDuration) / 60);
    perSecond.push(round1(wpmSec));
  }

  // Peak 5-second rolling window WPM
  let peakWindowWpm = 0;
  const times = state.correctTimestamps;
  let left = 0;
  for (let right = 0; right < times.length; right += 1) {
    while (times[right] - times[left] > 5000) left += 1;
    const count = right - left + 1;
    if (count >= 5) {
      const spanMs = Math.max(1000, times[right] - times[left]);
      const winWpm = (count / 5) / (spanMs / 60_000);
      if (winWpm > peakWindowWpm) peakWindowWpm = winWpm;
    }
  }
  if (peakWindowWpm === 0 && perSecond.length > 0) {
    peakWindowWpm = Math.max(...perSecond);
  }

  return {
    grossWpm: round2(grossRaw),
    netWpm: round2(netRaw),
    displayWpm: Math.round(netRaw),
    accuracy,
    typedChars,
    totalKeystrokes,
    correctKeystrokes: state.correctKeystrokes,
    errorKeystrokes: state.errorKeystrokes,
    uncorrectedErrors,
    backspaces: state.backspaces,
    finishT: Math.round(finishT),
    firstKeyMs: state.firstKeyMs,
    intervalMeanMs,
    intervalStdMs,
    peakWindowWpm: round2(peakWindowWpm),
    perSecond,
    keyStats: { ...state.keyStats },
  };
}

/**
 * Compute instantaneous rolling WPM over the last `windowMs` for live HUD & 3D car throttle.
 * @param {number[]} timestamps
 * @param {number} nowT
 * @param {number} [windowMs]
 * @returns {number}
 */
export function computeRollingWpm(timestamps, nowT, windowMs = 2000) {
  if (!timestamps.length) return 0;
  const cutoff = nowT - windowMs;
  let count = 0;
  for (let i = timestamps.length - 1; i >= 0; i -= 1) {
    if (timestamps[i] >= cutoff) count += 1;
    else break;
  }
  return (count / 5) / (windowMs / 60_000);
}
