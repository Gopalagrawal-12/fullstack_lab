import crypto from 'node:crypto';
import { CONSTANTS } from '../config/constants.js';
import { CHAR_TO_KEY } from './keyboardLayout.js';

/**
 * Pure D21 / Addendum A1 Track Profile builder.
 * Zero I/O, zero Date.now(), zero Math.random().
 * Never embeds any text characters or words in the returned profile.
 */

function hashTextSeed(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function createSeededRng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function splitTokens(text, mode) {
  const tokens = [];
  const regex = mode === 'CODE' ? /[ \t]+|\n|[A-Za-z0-9_]+|[^\sA-Za-z0-9_]+/g : /\S+/g;
  let match;
  while ((match = regex.exec(text)) !== null) {
    const value = match[0];
    const from = match.index;
    const to = from + value.length;
    const isLeadingIndent =
      mode === 'CODE' && /^[ \t]+$/.test(value) && (from === 0 || text[from - 1] === '\n');
    if (mode === 'CODE' && /^[ \t]+$/.test(value) && !isLeadingIndent) continue;
    tokens.push({ value, from, to, isLeadingIndent });
  }
  return tokens;
}

function scoreWordDifficulty(token) {
  if (token.isLeadingIndent || token.value === '\n') return 0.05;
  const word = token.value;
  if (!word.length) return 0;

  let offHome = 0;
  let pinky = 0;
  let special = 0;
  let sameFinger = 0;
  let sameHand = 0;
  let doubled = 0;
  let prevMeta = null;
  let prevChar = '';

  for (let i = 0; i < word.length; i += 1) {
    const ch = word[i];
    const meta = CHAR_TO_KEY.get(ch);
    if (meta) {
      if (!meta.homeRow) offHome += 1;
      if (meta.pinky) pinky += 1;
      if (meta.shifted || !/[a-zA-Z]/.test(ch)) special += 1;
      if (prevMeta) {
        if (prevMeta.finger === meta.finger && ch !== prevChar) sameFinger += 1;
        if (prevMeta.hand === meta.hand) sameHand += 1;
      }
    } else {
      special += 1;
    }
    if (ch === prevChar) doubled += 1;
    prevMeta = meta || null;
    prevChar = ch;
  }

  const n = word.length;
  const bigrams = Math.max(1, n - 1);
  const raw =
    0.2 * Math.min(1, n / 12) +
    0.18 * (offHome / n) +
    0.16 * (pinky / n) +
    0.22 * (special / n) +
    0.12 * (sameFinger / bigrams) +
    0.07 * (sameHand / bigrams) +
    0.05 * (doubled / bigrams);

  return Math.max(0, Math.min(1, Number(raw.toFixed(4))));
}

function classifyWithHysteresis(diff, prevType, thresholds) {
  const h = thresholds.HYSTERESIS ?? 0.03;
  if (diff >= thresholds.HAIRPIN || (prevType === 'HAIRPIN' && diff >= thresholds.HAIRPIN - h)) {
    return 'HAIRPIN';
  }
  if (diff >= thresholds.CORNER || (prevType === 'CORNER' && diff >= thresholds.CORNER - h)) {
    return 'CORNER';
  }
  if (diff >= thresholds.KINK || (prevType === 'KINK' && diff >= thresholds.KINK - h)) {
    return 'KINK';
  }
  return 'STRAIGHT';
}

const SEVERITY = { STRAIGHT: 0, KINK: 1, CORNER: 2, HAIRPIN: 3 };

export function buildTrackProfile(text, mode = 'QUOTES', cfg = CONSTANTS) {
  const totalChars = text.length;
  const seed = hashTextSeed(`${mode}:${text}`);
  const rng = createSeededRng(seed);
  const thresholds = cfg.TRACK_THRESHOLDS || CONSTANTS.TRACK_THRESHOLDS;
  const launchStraight = cfg.TRACK_LAUNCH_STRAIGHT_CHARS ?? 18;
  const finishStraight = cfg.TRACK_FINISH_STRAIGHT_CHARS ?? 10;
  const minCornerLen = cfg.TRACK_MIN_CORNER_CHARS ?? 8;
  const mergeGap = cfg.TRACK_MERGE_GAP_CHARS ?? 6;
  const maxCorners = cfg.TRACK_MAX_CORNERS ?? 12;

  const finalize = (segments) => {
    const content = { version: 1, totalChars, segments };
    const hash = crypto
      .createHash('sha256')
      .update(JSON.stringify(content))
      .digest('hex')
      .slice(0, 16);
    return { version: 1, hash, totalChars, segments };
  };

  if (totalChars === 0) return finalize([]);

  const tokens = splitTokens(text, mode);
  if (tokens.length === 0) {
    return finalize([{ i: 0, type: 'STRAIGHT', from: 0, to: totalChars, difficulty: 0, dir: null }]);
  }

  const rawScores = tokens.map(scoreWordDifficulty);
  const smoothed = rawScores.map((_, idx) => {
    const a = rawScores[Math.max(0, idx - 1)];
    const b = rawScores[idx];
    const c = rawScores[Math.min(rawScores.length - 1, idx + 1)];
    return (a + b + c) / 3;
  });

  const usableStart = Math.min(totalChars, launchStraight);
  const usableEnd = Math.max(usableStart, totalChars - finishStraight);

  let prevType = 'STRAIGHT';
  let corners = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    const from = Math.max(usableStart, tok.from);
    const to = Math.min(usableEnd, tok.to);
    if (to <= from) {
      prevType = 'STRAIGHT';
      continue;
    }
    const type = classifyWithHysteresis(smoothed[i], prevType, thresholds);
    prevType = type;
    if (type !== 'STRAIGHT') {
      const last = corners[corners.length - 1];
      if (last && from - last.to < mergeGap) {
        last.to = to;
        last.difficulty = Math.max(last.difficulty, smoothed[i]);
        if (SEVERITY[type] > SEVERITY[last.type]) last.type = type;
      } else {
        corners.push({ type, from, to, difficulty: smoothed[i] });
      }
    }
  }

  corners = corners.filter((c) => c.to - c.from >= minCornerLen);

  if (corners.length > maxCorners) {
    corners = [...corners]
      .sort((a, b) => b.difficulty - a.difficulty)
      .slice(0, maxCorners)
      .sort((a, b) => a.from - b.from);
  }

  let nextDir = rng() > 0.5 ? 'L' : 'R';
  for (const c of corners) {
    c.dir = nextDir;
    nextDir = nextDir === 'L' ? 'R' : 'L';
  }

  const segments = [];
  let cursor = 0;
  let segIndex = 0;
  for (const c of corners) {
    if (c.from > cursor) {
      segments.push({
        i: segIndex++,
        type: 'STRAIGHT',
        from: cursor,
        to: c.from,
        difficulty: 0.1,
        dir: null,
      });
    }
    segments.push({
      i: segIndex++,
      type: c.type,
      from: c.from,
      to: c.to,
      difficulty: Number(c.difficulty.toFixed(3)),
      dir: c.dir,
    });
    cursor = c.to;
  }
  if (cursor < totalChars) {
    segments.push({
      i: segIndex++,
      type: 'STRAIGHT',
      from: cursor,
      to: totalChars,
      difficulty: 0.1,
      dir: null,
    });
  }

  return finalize(segments);
}
