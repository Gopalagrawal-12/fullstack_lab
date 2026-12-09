import { describe, expect, it } from 'vitest';
import engineVectors from '../vectors/engine.json';
import trackVectors from '../vectors/trackProfile.json';
import { applyKeyMut, init, replay } from '../../src/domain/typingEngine.js';
import { scoreEngineResult } from '../../src/domain/scoring.js';
import { computeBreakdown } from '../../src/domain/breakdown.js';
import { buildTrackProfile } from '../../src/domain/trackProfile.js';
import { getDayKeyIST, getPeriodStartUTC, getWeekStartUTC } from '../../src/domain/timeWindows.js';
import { analyse } from '../../src/domain/anticheat/analyse.js';
import { simulateHuman } from '../../scripts/simulateHuman.js';

function buildKeysForNeha(text) {
  expect(text.length).toBe(230);
  const errorAt = new Set([12, 37, 64, 91, 118, 145, 172, 199, 215]);
  const keys = [];
  const totalEvents = 230 + 18;
  let step = 0;
  const ts = () => Math.round((++step / totalEvents) * 40600);
  for (let i = 0; i < text.length; i += 1) {
    if (errorAt.has(i)) {
      keys.push({ k: text[i] === 'x' ? 'z' : 'x', t: ts() });
      keys.push({ k: 'Backspace', t: ts() });
    }
    keys.push({ k: text[i], t: i === text.length - 1 ? 40600 : ts() });
  }
  return keys;
}

describe('P4 Pure Domain Core', () => {
  it('reproduces Neha vector identically across incremental applyKeyMut and replay', () => {
    const neha = engineVectors.vectors.find((v) => v.name === 'Neha');
    const keys = buildKeysForNeha(neha.text);

    // Incremental batch path
    const inc = init(neha.text, { mode: neha.mode, stopOnError: neha.stopOnError });
    for (const ev of keys) applyKeyMut(inc, ev);

    // Replay path
    const rep = replay(neha.text, keys, { mode: neha.mode, stopOnError: neha.stopOnError });
    expect(inc).toEqual(rep);

    const score = scoreEngineResult(rep);
    const bd = computeBreakdown(neha.text, rep.acceptedKeys, rep);

    expect(score.displayNetWpm).toBe(neha.expected.displayWpm);
    expect(score.displayAccuracy).toBe(neha.expected.accuracy);
    expect(bd.grossWpm).toBe(neha.expected.grossWpm);
    expect(bd.correctKeystrokes).toBe(neha.expected.correctKeystrokes);
    expect(bd.errorKeystrokes).toBe(neha.expected.errorKeystrokes);
    expect(bd.totalKeystrokes).toBe(neha.expected.totalKeystrokes);
    expect(bd.backspaces).toBe(neha.expected.backspaces);
    expect(bd.finishT).toBe(neha.expected.finishT);
  });

  it('handles CODE auto-indent, stopOnError=false uncorrected errors, and zero-keystroke DNF', () => {
    const codeAuto = engineVectors.vectors.find((v) => v.name === 'CodeAutoIndent');
    const rAuto = replay(codeAuto.text, codeAuto.keys, { mode: 'CODE', stopOnError: true });
    expect(rAuto.finished).toBe(true);
    expect(rAuto.buffer.length).toBe(codeAuto.text.length);
    // 4 leading spaces were auto-indented, not counted as keystrokes
    expect(rAuto.totalKeystrokes).toBe(codeAuto.keys.length);

    const codeErr = engineVectors.vectors.find((v) => v.name === 'CodeModeStopOnErrorDisabled');
    const rErr = replay(codeErr.text, codeErr.keys, { mode: 'CODE', stopOnError: false });
    expect(rErr.finished).toBe(true);
    expect(rErr.uncorrectedErrors).toBe(1);
    const scErr = scoreEngineResult(rErr);
    expect(scErr.netWpm).toBeLessThan(scErr.grossWpm);

    const dnf = engineVectors.vectors.find((v) => v.name === 'ZeroKeystrokeDNF');
    const rDnf = replay(dnf.text, dnf.keys, { mode: 'QUOTES', stopOnError: true });
    const scDnf = scoreEngineResult(rDnf, 10_000);
    expect(scDnf.dnf).toBe(true);
    expect(scDnf.netWpm).toBe(0);
    expect(scDnf.accuracy).toBe(0);
  });

  it('builds deterministic trackProfile across all 12 vectors without leaking any characters (< 5ms)', () => {
    for (const v of trackVectors.vectors) {
      const p1 = buildTrackProfile(v.text, v.mode);
      const t0 = performance.now();
      const p2 = buildTrackProfile(v.text, v.mode);
      const dt = performance.now() - t0;

      expect(p1).toEqual(p2);
      expect(dt).toBeLessThan(5);
      expect(p1.segments[0].type).toBe('STRAIGHT');
      expect(p1.segments[p1.segments.length - 1].type).toBe('STRAIGHT');
      const serialized = JSON.stringify(p1);
      // Verify no raw word from text appears inside serialized trackProfile
      const sampleWord = v.text.split(/\s+/).find((w) => w.length >= 6);
      if (sampleWord) {
        expect(serialized).not.toContain(sampleWord);
      }
    }
  });

  it('computes IST daily & weekly boundaries across week rollover and month end', () => {
    // Sunday 2026-03-01 23:45:00 IST = 2026-03-01 18:15:00 UTC -> same week as Mon Feb 23
    const sunNightIST = Date.UTC(2026, 2, 1, 18, 15, 0);
    expect(getDayKeyIST(sunNightIST)).toBe('2026-03-01');
    const weekStartSun = getWeekStartUTC(sunNightIST);
    expect(getDayKeyIST(weekStartSun.getTime())).toBe('2026-02-23');

    // Monday 2026-03-02 00:05:00 IST = 2026-03-01 18:35:00 UTC -> rolled to new week!
    const monMorningIST = Date.UTC(2026, 2, 1, 18, 35, 0);
    expect(getDayKeyIST(monMorningIST)).toBe('2026-03-02');
    const weekStartMon = getWeekStartUTC(monMorningIST);
    expect(getDayKeyIST(weekStartMon.getTime())).toBe('2026-03-02');
    expect(getPeriodStartUTC('alltime', monMorningIST)).toBeNull();
  });

  it('anti-cheat passes honest 60/150 WPM & honest blur, and flags bots/paste/tamper/coarse', () => {
    const sampleText =
      'The pit wall telemetry channel runs clean across every sector when the driver keeps steady cadence and avoids clipboard shortcuts.';

    // 1. Honest 60 WPM
    const k60 = simulateHuman({ text: sampleText, targetWpm: 60, seed: 11 });
    const r60 = scoreEngineResult(replay(sampleText, k60));
    expect(analyse(k60, r60).flagged).toBe(false);

    // 2. Honest 150 WPM (must NOT flag)
    const k150 = simulateHuman({ text: sampleText, targetWpm: 150, errorRate: 0.02, seed: 22 });
    const r150 = scoreEngineResult(replay(sampleText, k150));
    expect(analyse(k150, r150).flagged).toBe(false);

    // 3. Honest blur (no keys typed during blur window -> must NOT flag)
    const honestBlurSignals = [
      { type: 'blur', t: k60[5].t + 1 },
      { type: 'focus', t: k60[5].t + 5 },
    ];
    expect(analyse(k60, r60, honestBlurSignals).flagged).toBe(false);

    // 4. 380 WPM bot with flat 30ms gaps -> SPEED_CEILING + LOW_VARIANCE
    const botKeys = sampleText.split('').map((k, i) => ({ k, t: 200 + i * 31 }));
    const rBot = scoreEngineResult(replay(sampleText, botKeys));
    const botFlag = analyse(botKeys, rBot);
    expect(botFlag.flagged).toBe(true);
    expect(botFlag.reasons).toContain('SPEED_CEILING');
    expect(botFlag.reasons).toContain('LOW_VARIANCE');

    // 5. Paste burst
    const pasteFlag = analyse(k60, r60, [{ type: 'paste', t: 1000 }]);
    expect(pasteFlag.flagged).toBe(true);
    expect(pasteFlag.reasons).toContain('PASTE');

    // 6. Forged-timestamp + first key < 120ms -> CLOCK_TAMPER (0.5) + IMPOSSIBLE_FIRST_KEY (0.3) = 0.8
    const earlyKeys = [{ k: 'T', t: 40 }, ...k60.slice(1)];
    const tamperFlag = analyse(earlyKeys, r60, [], { clockTamperCount: 2 });
    expect(tamperFlag.flagged).toBe(true);
    expect(tamperFlag.reasons).toContain('CLOCK_TAMPER');

    // 7. Coarse timer (100ms multiples) skips LOW_VARIANCE & identical-TS PASTE
    const coarseKeys = sampleText.split('').map((k, i) => ({
      k,
      t: 200 + Math.floor(i / 2) * 200, // 100ms multiples, <=2 chars per timestamp
    }));
    const rCoarse = scoreEngineResult(replay(sampleText, coarseKeys));
    const coarseRes = analyse(coarseKeys, rCoarse);
    expect(coarseRes.details.coarseTimer).toBe(true);
    expect(coarseRes.reasons).not.toContain('LOW_VARIANCE');
  });
});
