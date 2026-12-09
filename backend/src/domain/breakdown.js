import { scoreEngineResult } from './scoring.js';

/**
 * Pure D22 / Addendum A3 score breakdown derived from the exact engine counters.
 * Uses the 2-second sliding window defined for SPEED_CEILING to compute `peakWindowWpm`.
 */
export function computeBreakdown(text, acceptedKeys, engineResult, _signals = []) {
  const headline = scoreEngineResult(engineResult);
  const effectiveMs = Math.max(100, headline.finishT || engineResult.lastKeyMs || 0);

  // Inter-key intervals across accepted keys
  const intervals = [];
  for (let i = 1; i < acceptedKeys.length; i += 1) {
    intervals.push(Math.max(0, acceptedKeys[i].t - acceptedKeys[i - 1].t));
  }

  let intervalMeanMs = 0;
  let intervalStdMs = 0;
  if (intervals.length > 0) {
    intervalMeanMs = intervals.reduce((a, b) => a + b, 0) / intervals.length;
    const variance =
      intervals.reduce((acc, v) => acc + (v - intervalMeanMs) ** 2, 0) / intervals.length;
    intervalStdMs = Math.sqrt(variance);
  }

  // Per-second WPM array
  const totalSec = Math.min(3600, Math.max(1, Math.ceil(effectiveMs / 1000)));
  const perSecond = [];
  for (let s = 0; s < totalSec; s += 1) {
    const chars = engineResult.perSecondBuckets[s] || 0;
    const durSec = s === totalSec - 1 && effectiveMs % 1000 !== 0 ? (effectiveMs % 1000) / 1000 : 1;
    const wpm = (chars / 5) / (Math.max(0.25, durSec) / 60);
    perSecond.push(Math.round(wpm * 10) / 10);
  }

  // 2-second sliding window peak WPM (same window definition as SPEED_CEILING)
  let peakWindowWpm = 0;
  const times = engineResult.correctTimestamps;
  let left = 0;
  for (let right = 0; right < times.length; right += 1) {
    while (times[right] - times[left] > 2000) left += 1;
    const count = right - left + 1;
    if (count >= 5) {
      const spanMs = Math.max(500, times[right] - times[left]);
      const winWpm = (count / 5) / (spanMs / 60_000);
      if (winWpm > peakWindowWpm) peakWindowWpm = winWpm;
    }
  }
  if (peakWindowWpm === 0 && perSecond.length > 0) {
    peakWindowWpm = Math.max(...perSecond);
  }

  return {
    grossWpm: Math.round(headline.grossWpm * 100) / 100,
    netWpm: Math.round(headline.netWpm * 100) / 100,
    typedChars: headline.typedChars,
    totalKeystrokes: headline.totalKeystrokes,
    correctKeystrokes: headline.correctKeystrokes,
    errorKeystrokes: headline.errorKeystrokes,
    uncorrectedErrors: headline.uncorrectedErrors,
    backspaces: headline.backspaces,
    finishT: headline.finishT,
    firstKeyMs: engineResult.firstKeyMs,
    intervalMeanMs: Math.round(intervalMeanMs * 100) / 100,
    intervalStdMs: Math.round(intervalStdMs * 100) / 100,
    peakWindowWpm: Math.round(peakWindowWpm * 100) / 100,
    perSecond,
    keyStats: engineResult.keyStats,
  };
}
