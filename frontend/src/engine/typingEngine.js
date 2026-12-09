import { normalizePhysicalKey } from './keyboardLayout.js';
import { computeBreakdown } from './scoring.js';

/**
 * Pure mirror of the TypeRace typing engine (no DOM, no Date.now, no I/O).
 * Handles stopOnError (D4) and standard unblocked mode cleanly with one buffer model.
 */

/**
 * @typedef {{
 *   text: string,
 *   mode: 'QUOTES' | 'CODE' | 'HINGLISH' | 'NUMBERS',
 *   stopOnError: boolean,
 *   typed: string[],
 *   correctKeystrokes: number,
 *   errorKeystrokes: number,
 *   totalKeystrokes: number,
 *   backspaces: number,
 *   firstKeyMs: number | null,
 *   lastKeyMs: number | null,
 *   finishT: number | null,
 *   finished: boolean,
 *   intervals: number[],
 *   correctTimestamps: number[],
 *   perSecondBuckets: Record<number, number>,
 *   keyStats: Record<string, { presses: number, errors: number }>,
 * }} EngineState
 */

/**
 * Create a fresh typing engine state.
 * @param {string} text
 * @param {{ mode?: 'QUOTES' | 'CODE' | 'HINGLISH' | 'NUMBERS', stopOnError?: boolean }} [opts]
 * @returns {EngineState}
 */
export function createEngine(text, opts = {}) {
  return {
    text: String(text || ''),
    mode: opts.mode || 'QUOTES',
    stopOnError: opts.stopOnError ?? true,
    typed: [],
    correctKeystrokes: 0,
    errorKeystrokes: 0,
    totalKeystrokes: 0,
    backspaces: 0,
    firstKeyMs: null,
    lastKeyMs: null,
    finishT: null,
    finished: false,
    intervals: [],
    correctTimestamps: [],
    perSecondBuckets: {},
    keyStats: {},
  };
}

/**
 * Count how many characters in `state.typed` currently mismatch `state.text`.
 * @param {EngineState} state
 * @returns {number}
 */
export function countBufferErrors(state) {
  let err = 0;
  for (let i = 0; i < state.typed.length; i += 1) {
    if (state.typed[i] !== state.text[i]) err += 1;
  }
  return err;
}

/**
 * Return the contiguous correct prefix length (authoritative progress cursor).
 * @param {EngineState} state
 * @returns {number}
 */
export function getCorrectPrefixLength(state) {
  let i = 0;
  while (i < state.typed.length && state.typed[i] === state.text[i]) {
    i += 1;
  }
  return i;
}

/**
 * Apply a single keystroke `{ k, t }` to the engine.
 * Returns `{ accepted: boolean, correct: boolean | null, finished: boolean, reason?: string }`.
 *
 * @param {EngineState} state
 * @param {string} k Single character, `'Backspace'`, or `'\n'` (in CODE mode)
 * @param {number} t Milliseconds since race start (`>= 0`)
 */
export function applyKey(state, k, t) {
  if (state.finished) {
    return { accepted: false, correct: null, finished: true, reason: 'ALREADY_FINISHED' };
  }
  const timeMs = Math.max(0, Number(t) || 0);

  if (k === 'Backspace') {
    if (state.typed.length === 0) {
      return { accepted: false, correct: null, finished: false, reason: 'EMPTY_BUFFER' };
    }
    state.typed.pop();
    state.backspaces += 1;
    if (state.lastKeyMs !== null) {
      state.intervals.push(Math.max(0, timeMs - state.lastKeyMs));
    }
    state.lastKeyMs = timeMs;
    return { accepted: true, correct: null, finished: false };
  }

  // Only Enter->'\n' in CODE mode or single printable char (D5)
  const keyChar = k === 'Enter' ? '\n' : k;
  if (keyChar === '\n' && state.mode !== 'CODE') {
    return { accepted: false, correct: null, finished: false, reason: 'ENTER_CODE_ONLY' };
  }
  if (typeof keyChar !== 'string' || keyChar.length !== 1) {
    return { accepted: false, correct: null, finished: false, reason: 'NON_CHAR' };
  }

  // D4 stopOnError: if an error is already in the buffer, ignore further printable keys
  if (state.stopOnError && countBufferErrors(state) > 0) {
    return { accepted: false, correct: false, finished: false, reason: 'STOP_ON_ERROR' };
  }

  if (state.typed.length >= state.text.length) {
    return { accepted: false, correct: null, finished: false, reason: 'AT_END' };
  }

  const idx = state.typed.length;
  const expected = state.text[idx];
  const isCorrect = keyChar === expected;

  state.typed.push(keyChar);
  state.totalKeystrokes += 1;

  if (state.firstKeyMs === null) state.firstKeyMs = timeMs;
  if (state.lastKeyMs !== null) {
    state.intervals.push(Math.max(0, timeMs - state.lastKeyMs));
  }
  state.lastKeyMs = timeMs;

  const physicalKey = normalizePhysicalKey(expected);
  if (!state.keyStats[physicalKey]) {
    state.keyStats[physicalKey] = { presses: 0, errors: 0 };
  }
  state.keyStats[physicalKey].presses += 1;

  if (isCorrect) {
    state.correctKeystrokes += 1;
    state.correctTimestamps.push(timeMs);
    const sec = Math.floor(timeMs / 1000);
    state.perSecondBuckets[sec] = (state.perSecondBuckets[sec] || 0) + 1;

    // D5: After a correct Enter in CODE mode, auto-advance over leading indentation spaces
    if (keyChar === '\n' && state.mode === 'CODE') {
      while (state.typed.length < state.text.length && state.text[state.typed.length] === ' ') {
        state.typed.push(' ');
      }
    }
  } else {
    state.errorKeystrokes += 1;
    state.keyStats[physicalKey].errors += 1;
  }

  const reachedEnd = state.typed.length === state.text.length;
  const canFinish = state.stopOnError ? reachedEnd && countBufferErrors(state) === 0 : reachedEnd;

  if (canFinish) {
    state.finished = true;
    state.finishT = timeMs;
  }

  return { accepted: true, correct: isCorrect, finished: state.finished };
}

/**
 * Evaluate a full sequence of key events against text and return final state + breakdown.
 * @param {string} text
 * @param {Array<{ k: string, t: number }>} keys
 * @param {{ mode?: 'QUOTES' | 'CODE' | 'HINGLISH' | 'NUMBERS', stopOnError?: boolean }} [opts]
 */
export function evaluateKeys(text, keys, opts = {}) {
  const state = createEngine(text, opts);
  for (const ev of keys) {
    applyKey(state, ev.k, ev.t);
    if (state.finished) break;
  }
  const breakdown = computeBreakdown(state);
  return { state, breakdown };
}
