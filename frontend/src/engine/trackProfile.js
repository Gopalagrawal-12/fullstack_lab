import { CHAR_TO_KEY } from './keyboardLayout.js';

/**
 * Deterministic client-side trackProfile builder matching Backend Addendum A1:
 * buildTrackProfile(text, mode) -> { version: 1, hash, totalChars, segments }
 * Pure: no I/O, no Date.now, no Math.random.
 * Used as fallback when practice/preview omits trackProfile and for 3D track geometry tests.
 */

const THRESHOLDS = {
  KINK: 0.35,
  CORNER: 0.55,
  HAIRPIN: 0.75,
};

const LAUNCH_STRAIGHT_CHARS = 18;
const FINISH_STRAIGHT_CHARS = 10;
const MIN_CORNER_LEN = 8;
const MERGE_GAP_CHARS = 6;
const MAX_CORNERS = 12;

/**
 * FNV-1a 32-bit deterministic hash.
 * @param {string} str
 * @returns {string}
 */
export function hashText(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/**
 * Seeded PRNG (mulberry32).
 * @param {number} seed
 * @returns {() => number}
 */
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
  const lengthScore = Math.min(1, n / 12);
  const offHomeRatio = offHome / n;
  const pinkyRatio = pinky / n;
  const specialRatio = special / n;
  const sameFingerRatio = sameFinger / bigrams;
  const lowAltRatio = sameHand / bigrams;
  const doubledRatio = doubled / bigrams;

  const raw =
    0.2 * lengthScore +
    0.18 * offHomeRatio +
    0.16 * pinkyRatio +
    0.22 * specialRatio +
    0.12 * sameFingerRatio +
    0.07 * lowAltRatio +
    0.05 * doubledRatio;

  return Math.max(0, Math.min(1, Number(raw.toFixed(4))));
}

function classify(diff, prevType) {
  const h = 0.03;
  if (diff >= THRESHOLDS.HAIRPIN || (prevType === 'HAIRPIN' && diff >= THRESHOLDS.HAIRPIN - h)) {
    return 'HAIRPIN';
  }
  if (diff >= THRESHOLDS.CORNER || (prevType === 'CORNER' && diff >= THRESHOLDS.CORNER - h)) {
    return 'CORNER';
  }
  if (diff >= THRESHOLDS.KINK || (prevType === 'KINK' && diff >= THRESHOLDS.KINK - h)) {
    return 'KINK';
  }
  return 'STRAIGHT';
}

const SEVERITY = { STRAIGHT: 0, KINK: 1, CORNER: 2, HAIRPIN: 3 };

/**
 * Build a deterministic trackProfile from text + mode.
 * @param {string} text
 * @param {'QUOTES' | 'CODE' | 'HINGLISH' | 'NUMBERS'} [mode]
 */
export function buildTrackProfile(text, mode = 'QUOTES') {
  const totalChars = text.length;
  const hash = hashText(`${mode}:${text}`);
  const rng = createSeededRng(parseInt(hash, 16));

  if (totalChars === 0) {
    return { version: 1, hash, totalChars: 0, segments: [] };
  }

  const tokens = splitTokens(text, mode);
  if (tokens.length === 0) {
    return {
      version: 1,
      hash,
      totalChars,
      segments: [{ i: 0, type: 'STRAIGHT', from: 0, to: totalChars, difficulty: 0, dir: null }],
    };
  }

  const rawScores = tokens.map(scoreWordDifficulty);
  // 3-word smoothing window
  const smoothed = rawScores.map((_, idx) => {
    const a = rawScores[Math.max(0, idx - 1)];
    const b = rawScores[idx];
    const c = rawScores[Math.min(rawScores.length - 1, idx + 1)];
    return (a + b + c) / 3;
  });

  // Build candidate corner intervals excluding launch (first 18) & finish (last 10)
  const usableStart = Math.min(totalChars, LAUNCH_STRAIGHT_CHARS);
  const usableEnd = Math.max(usableStart, totalChars - FINISH_STRAIGHT_CHARS);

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
    const type = classify(smoothed[i], prevType);
    prevType = type;
    if (type !== 'STRAIGHT') {
      const last = corners[corners.length - 1];
      if (last && from - last.to < MERGE_GAP_CHARS) {
        last.to = to;
        last.difficulty = Math.max(last.difficulty, smoothed[i]);
        if (SEVERITY[type] > SEVERITY[last.type]) last.type = type;
      } else {
        corners.push({ type, from, to, difficulty: smoothed[i] });
      }
    }
  }

  // Enforce minimum corner length (8 chars)
  corners = corners.filter((c) => c.to - c.from >= MIN_CORNER_LEN);

  // Max 12 corners (keep the hardest)
  if (corners.length > MAX_CORNERS) {
    const ranked = [...corners]
      .sort((a, b) => b.difficulty - a.difficulty)
      .slice(0, MAX_CORNERS)
      .sort((a, b) => a.from - b.from);
    corners = ranked;
  }

  // Assign alternating L/R direction seeded from text hash
  let nextDir = rng() > 0.5 ? 'L' : 'R';
  for (const c of corners) {
    c.dir = nextDir;
    nextDir = nextDir === 'L' ? 'R' : 'L';
  }

  // Fill gaps with STRAIGHT segments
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

  return { version: 1, hash, totalChars, segments };
}
