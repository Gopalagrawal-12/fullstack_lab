import crypto from 'node:crypto';
import { CONSTANTS } from '../config/constants.js';
import { AppError } from '../utils/AppError.js';
import { ERROR_CODES } from '../utils/errorCodes.js';

/**
 * Normalize mode aliases so QUOTE and QUOTES map consistently to 'QUOTES'.
 * @param {string} mode
 * @returns {'QUOTES' | 'CODE' | 'HINGLISH' | 'NUMBERS'}
 */
export function normalizeMode(mode) {
  const upper = String(mode || 'QUOTES').toUpperCase().trim();
  if (upper === 'QUOTE') return 'QUOTES';
  if (CONSTANTS.MODES.includes(upper)) return /** @type {any} */ (upper);
  throw new AppError({
    code: ERROR_CODES.VALIDATION_ERROR,
    httpStatus: 400,
    message: `Unsupported mode '${mode}'.`,
  });
}

/**
 * Pure NFC + smart-quote/dash/ellipsis -> printable ASCII normalization.
 * @param {string} raw
 * @returns {string}
 */
export function normalizeTextBody(raw = '') {
  return String(raw)
    .normalize('NFC')
    .replace(/[\u2018\u2019\u201A]/g, "'")
    .replace(/[\u201C\u201D\u201E]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\r\n/g, '\n')
    .trim();
}

/**
 * Pure deterministic difficulty classification ('EASY' | 'MEDIUM' | 'HARD').
 * Formula combines special-symbol/digit share (45%), uppercase/shift share (25%),
 * average token length (20%), and multi-line/newline density (10%).
 *
 * @param {string} body
 * @param {'QUOTES' | 'CODE' | 'HINGLISH' | 'NUMBERS'} mode
 * @returns {'EASY' | 'MEDIUM' | 'HARD'}
 */
export function computeDifficulty(body, mode) {
  const len = Math.max(1, body.length);
  let symbolsOrDigits = 0;
  let uppercase = 0;
  let newlines = 0;

  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i];
    if (ch === '\n') newlines += 1;
    else if (/[A-Z]/.test(ch)) uppercase += 1;
    else if (/[^a-z ]/.test(ch)) symbolsOrDigits += 1;
  }

  const words = body.split(/\s+/).filter(Boolean);
  const avgWordLen =
    words.length > 0 ? words.reduce((a, w) => a + w.length, 0) / words.length : 4;

  const symScore = Math.min(1, (symbolsOrDigits / len) * 3.5);
  const upperScore = Math.min(1, (uppercase / len) * 5);
  const wordLenScore = Math.min(1, Math.max(0, (avgWordLen - 3.5) / 5));
  const lineScore = mode === 'CODE' ? Math.min(1, (newlines / len) * 15) : 0;

  const composite = 0.45 * symScore + 0.25 * upperScore + 0.2 * wordLenScore + 0.1 * lineScore;
  if (composite >= 0.48) return 'HARD';
  if (composite >= 0.24) return 'MEDIUM';
  return 'EASY';
}

/**
 * Validate, normalize, and hash a submitted text body (pure, throws AppError on fault).
 * @param {string} rawBody
 * @param {string} modeInput
 */
export function validateAndNormalizeText(rawBody, modeInput) {
  const mode = normalizeMode(modeInput);
  const body = normalizeTextBody(rawBody);
  const length = body.length;

  if (length < CONSTANTS.TEXT_MIN_CHARS || length > CONSTANTS.TEXT_MAX_CHARS) {
    throw new AppError({
      code: ERROR_CODES.TEXT_INVALID,
      httpStatus: 400,
      message: `Text length must be between ${CONSTANTS.TEXT_MIN_CHARS} and ${CONSTANTS.TEXT_MAX_CHARS} characters.`,
      details: { body: `Length is ${length} chars (required ${CONSTANTS.TEXT_MIN_CHARS}-${CONSTANTS.TEXT_MAX_CHARS}).` },
    });
  }

  for (let i = 0; i < length; i += 1) {
    const code = body.charCodeAt(i);
    if (code === 10 && mode === 'CODE') continue;
    if (code < 32 || code > 126) {
      throw new AppError({
        code: ERROR_CODES.TEXT_INVALID,
        httpStatus: 400,
        message: 'Text contains non-ASCII or non-printable characters.',
        details: { body: `Disallowed character at position ${i}.` },
      });
    }
  }

  const lower = body.toLowerCase();
  if (CONSTANTS.PROFANITY_WORDS.some((w) => new RegExp(`\\b${w}\\b`, 'i').test(lower))) {
    throw new AppError({
      code: ERROR_CODES.TEXT_INVALID,
      httpStatus: 400,
      message: 'Text failed profanity check.',
      details: { body: 'Contains disallowed language.' },
    });
  }

  const bodyHash = crypto.createHash('sha256').update(`${mode}:${body}`).digest('hex');
  const difficulty = computeDifficulty(body, mode);
  return { mode, body, bodyHash, length, difficulty };
}
