import { CONSTANTS } from '../../config/constants.js';
import {
  detectBlurProgress,
  detectCoarseTimer,
  detectLowVariance,
  detectPaste,
  detectSpeedCeiling,
} from './signals.js';

/**
 * Pure anti-cheat analyser (CHEAT-1, D18, D19).
 * Returns { flagged, reasons[], score, scores{}, details }.
 */
export function analyse(keys, result, signals = [], meta = {}, cfg = CONSTANTS) {
  const sortedKeys = [...(keys || [])].sort((a, b) => a.t - b.t);
  const coarseTimer = detectCoarseTimer(sortedKeys, cfg);
  const reasons = [];
  const scores = {};
  let hardFlag = false;
  let weightedScore = 0;

  // 1. SPEED_CEILING (hard)
  const speed = detectSpeedCeiling(sortedKeys, result, cfg);
  if (speed.hit) {
    hardFlag = true;
    reasons.push('SPEED_CEILING');
    scores.SPEED_CEILING = 1.0;
  }

  // 2. PASTE (hard)
  const paste = detectPaste(sortedKeys, signals, coarseTimer, cfg);
  if (paste.hit) {
    hardFlag = true;
    reasons.push('PASTE');
    scores.PASTE = 1.0;
  }

  // 3. LOW_VARIANCE (0.6, skipped when COARSE_TIMER)
  const variance = detectLowVariance(sortedKeys, coarseTimer, cfg);
  if (variance.hit) {
    reasons.push('LOW_VARIANCE');
    scores.LOW_VARIANCE = cfg.ANTICHEAT_WEIGHTS.LOW_VARIANCE;
    weightedScore += cfg.ANTICHEAT_WEIGHTS.LOW_VARIANCE;
  }

  // 4. BLUR (0.4, only if progress increased while blurred)
  const blur = detectBlurProgress(sortedKeys, signals);
  if (blur.hit) {
    reasons.push('BLUR');
    scores.BLUR = cfg.ANTICHEAT_WEIGHTS.BLUR;
    weightedScore += cfg.ANTICHEAT_WEIGHTS.BLUR;
  }

  // 5. IMPOSSIBLE_FIRST_KEY (0.3)
  const firstT = sortedKeys.length > 0 ? sortedKeys[0].t : null;
  if (firstT !== null && firstT < cfg.FIRST_KEY_MIN_MS) {
    reasons.push('IMPOSSIBLE_FIRST_KEY');
    scores.IMPOSSIBLE_FIRST_KEY = cfg.ANTICHEAT_WEIGHTS.IMPOSSIBLE_FIRST_KEY;
    weightedScore += cfg.ANTICHEAT_WEIGHTS.IMPOSSIBLE_FIRST_KEY;
  }

  // 6. SEQ_GAP (0.5)
  if ((meta.seqViolations || 0) > 0) {
    reasons.push('SEQ_GAP');
    scores.SEQ_GAP = cfg.ANTICHEAT_WEIGHTS.SEQ_GAP;
    weightedScore += cfg.ANTICHEAT_WEIGHTS.SEQ_GAP;
  }

  // 7. CLOCK_TAMPER (0.5)
  if ((meta.clockTamperCount || 0) > 0) {
    reasons.push('CLOCK_TAMPER');
    scores.CLOCK_TAMPER = cfg.ANTICHEAT_WEIGHTS.CLOCK_TAMPER;
    weightedScore += cfg.ANTICHEAT_WEIGHTS.CLOCK_TAMPER;
  }

  if (coarseTimer) {
    scores.COARSE_TIMER = 0;
  }

  const flagged = hardFlag || weightedScore >= cfg.FLAG_THRESHOLD_SCORE;

  return {
    flagged,
    reasons,
    score: Number((hardFlag ? Math.max(1, weightedScore) : weightedScore).toFixed(2)),
    scores,
    details: {
      coarseTimer,
      stdMs: variance.stdMs,
      peakWindowWpm: speed.peakWindowWpm,
      keysWhileBlurred: blur.keysWhileBlurred,
      firstKeyMs: firstT,
    },
  };
}
