import { normalizePhysicalKey } from './keyboardLayout.js';

/**
 * Pure deterministic typing engine reducer (no I/O, no Date.now, no Math.random).
 * Implements D4 (stopOnError toggle) and D5 (CODE mode Enter + auto-indent).
 * Used identically for live 10 Hz progress and final replay scoring.
 */

export function init(text, opts = {}) {
  return {
    text: String(text || ''),
    mode: opts.mode || 'QUOTES',
    stopOnError: opts.stopOnError ?? true,
    buffer: [],
    position: 0,
    uncorrectedErrors: 0,
    totalKeystrokes: 0,
    correctKeystrokes: 0,
    errorKeystrokes: 0,
    backspaces: 0,
    firstKeyMs: null,
    lastKeyMs: null,
    finishT: null,
    finished: false,
    acceptedKeys: [],
    correctTimestamps: [],
    perSecondBuckets: {},
    keyStats: {},
  };
}

function computePositionAndErrors(buffer, text) {
  let pos = 0;
  while (pos < buffer.length && buffer[pos] === text[pos]) pos += 1;
  let err = 0;
  for (let i = 0; i < buffer.length; i += 1) {
    if (buffer[i] !== text[i]) err += 1;
  }
  return { pos, err };
}

/**
 * Apply one keystroke `{ k, t }` incrementally to an engine state.
 * Mutates `state` in place for O(1) per-key cost when replaying 1000+ keys;
 * wrap with `structuredClone` if immutability across branches is needed.
 */
export function applyKeyMut(state, { k, t }) {
  if (state.finished) return { accepted: false, reason: 'ALREADY_FINISHED' };
  const timeMs = Math.max(0, Number(t) || 0);

  if (k === 'Backspace') {
    if (state.buffer.length === 0) {
      // D5: Backspace on empty buffer is a no-op and not counted
      return { accepted: false, reason: 'EMPTY_BUFFER' };
    }
    state.buffer.pop();
    state.backspaces += 1;
    state.lastKeyMs = timeMs;
    state.acceptedKeys.push({ k: 'Backspace', t: timeMs });
    const { pos, err } = computePositionAndErrors(state.buffer, state.text);
    state.position = pos;
    state.uncorrectedErrors = err;
    return { accepted: true, correct: null };
  }

  const keyChar = k === 'Enter' ? '\n' : k;
  if (keyChar === '\n' && state.mode !== 'CODE') {
    return { accepted: false, reason: 'ENTER_CODE_ONLY' };
  }
  if (typeof keyChar !== 'string' || keyChar.length !== 1) {
    return { accepted: false, reason: 'INVALID_KEY' };
  }

  // D4: stopOnError blocks further printable keys while any wrong char is in buffer
  if (state.stopOnError && state.uncorrectedErrors > 0) {
    return { accepted: false, reason: 'STOP_ON_ERROR' };
  }
  if (state.buffer.length >= state.text.length) {
    return { accepted: false, reason: 'AT_END' };
  }

  const idx = state.buffer.length;
  const expected = state.text[idx];
  const isCorrect = keyChar === expected;

  state.buffer.push(keyChar);
  state.totalKeystrokes += 1;
  if (state.firstKeyMs === null) state.firstKeyMs = timeMs;
  state.lastKeyMs = timeMs;
  state.acceptedKeys.push({ k: keyChar, t: timeMs });

  const physical = normalizePhysicalKey(expected);
  if (!state.keyStats[physical]) state.keyStats[physical] = { presses: 0, errors: 0 };
  state.keyStats[physical].presses += 1;

  if (isCorrect) {
    state.correctKeystrokes += 1;
    state.correctTimestamps.push(timeMs);
    const sec = Math.floor(timeMs / 1000);
    state.perSecondBuckets[sec] = (state.perSecondBuckets[sec] || 0) + 1;

    // D5: After a correct Enter in CODE mode, auto-advance over leading indentation spaces
    if (keyChar === '\n' && state.mode === 'CODE') {
      while (state.buffer.length < state.text.length && state.text[state.buffer.length] === ' ') {
        state.buffer.push(' ');
      }
    }
  } else {
    state.errorKeystrokes += 1;
    state.keyStats[physical].errors += 1;
  }

  const { pos, err } = computePositionAndErrors(state.buffer, state.text);
  state.position = pos;
  state.uncorrectedErrors = err;

  const atEnd = state.buffer.length === state.text.length;
  const canFinish = state.stopOnError ? atEnd && err === 0 : atEnd;
  if (canFinish) {
    state.finished = true;
    state.finishT = timeMs;
  }

  return { accepted: true, correct: isCorrect, finished: state.finished };
}

/**
 * Pure wrapper returning a new state copy.
 */
export function applyKey(state, ev) {
  const clone = {
    ...state,
    buffer: [...state.buffer],
    acceptedKeys: [...state.acceptedKeys],
    correctTimestamps: [...state.correctTimestamps],
    perSecondBuckets: { ...state.perSecondBuckets },
    keyStats: Object.fromEntries(
      Object.entries(state.keyStats).map(([k, v]) => [k, { ...v }])
    ),
  };
  applyKeyMut(clone, ev);
  return clone;
}

/**
 * Pure replay evaluator folding `applyKeyMut` over a key list.
 */
export function replay(text, keys, opts = {}) {
  const state = init(text, opts);
  for (const ev of keys || []) {
    applyKeyMut(state, ev);
    if (state.finished) break;
  }
  return state;
}
