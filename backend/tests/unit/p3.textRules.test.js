import { describe, expect, it } from 'vitest';
import {
  computeDifficulty,
  normalizeMode,
  normalizeTextBody,
  validateAndNormalizeText,
} from '../../src/domain/textRules.js';
import { AppError } from '../../src/utils/AppError.js';

describe('P3 Pure TextRules & Difficulty', () => {
  it('normalizes smart quotes, dashes, ellipsis, and mode aliases', () => {
    expect(normalizeMode('QUOTE')).toBe('QUOTES');
    expect(normalizeMode('CODE')).toBe('CODE');
    expect(normalizeTextBody('“Pit Wall” — speed… isn’t easy.')).toBe(
      '"Pit Wall" - speed... isn\'t easy.'
    );
  });

  it('rejects out-of-range, non-ASCII, and non-CODE newline texts', () => {
    expect(() => validateAndNormalizeText('too short', 'QUOTES')).toThrow(AppError);
    expect(() =>
      validateAndNormalizeText('A'.repeat(85) + '\n' + 'B'.repeat(10), 'QUOTES')
    ).toThrow(AppError);
    expect(() =>
      validateAndNormalizeText('Valid ASCII prefix '.repeat(5) + '🚀', 'QUOTES')
    ).toThrow(AppError);
    const validCode = validateAndNormalizeText(
      'const lap = (v) => {\n  return v * 2;\n};\n'.repeat(3),
      'CODE'
    );
    expect(validCode.mode).toBe('CODE');
    expect(validCode.difficulty).toBeTruthy();
  });

  it('classifies simple lowercase prose as EASY and symbol-dense code as HARD', () => {
    const easy = 'the smooth wind across the wide open plain makes every lap calm and steady';
    const hard = 'const r = /^(?=.*\\d{2,4})(?!.*\\s)[A-Z0-9_!@#$%^&*]+$/gm; // 99%!';
    expect(computeDifficulty(easy, 'QUOTES')).toBe('EASY');
    expect(computeDifficulty(hard, 'CODE')).toBe('HARD');
  });
});
