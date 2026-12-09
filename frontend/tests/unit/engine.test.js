import { describe, expect, it } from 'vitest';
import vectorsFixture from '../vectors/engine.json';
import { applyKey, createEngine, evaluateKeys } from '../../src/engine/typingEngine.js';
import { buildTrackProfile } from '../../src/engine/trackProfile.js';
import { buildReplayTimeline, evaluateReplayAt } from '../../src/engine/replay.js';
import { copy, getReasonCopy } from '../../src/copy.js';

function buildKeysForNeha(text) {
  // 230 chars text, 9 wrong keys injected at spread positions followed by Backspace, finish at 40600 ms
  expect(text.length).toBe(230);
  const errorAt = new Set([12, 37, 64, 91, 118, 145, 172, 199, 215]);
  const keys = [];
  const totalEvents = 230 + 18; // 230 correct + 9 wrong + 9 backspaces
  let step = 0;
  const ts = () => Math.round((++step / totalEvents) * 40600);

  for (let i = 0; i < text.length; i += 1) {
    if (errorAt.has(i)) {
      const wrongChar = text[i] === 'x' ? 'z' : 'x';
      keys.push({ k: wrongChar, t: ts() });
      keys.push({ k: 'Backspace', t: ts() });
    }
    keys.push({ k: text[i], t: i === text.length - 1 ? 40600 : ts() });
  }
  return keys;
}

describe('F3 Typing Engine & TrackProfile', () => {
  it('matches the Neha vector (230 correct, 9 wrong, 239 keystrokes, 67.98 gross, 68 net, 96.2%, 40.6s)', () => {
    const neha = vectorsFixture.vectors.find((v) => v.name === 'Neha');
    const keys = buildKeysForNeha(neha.text);
    const { state, breakdown } = evaluateKeys(neha.text, keys, {
      mode: neha.mode,
      stopOnError: neha.stopOnError,
    });

    expect(state.finished).toBe(true);
    expect(breakdown.correctKeystrokes).toBe(neha.expected.correctKeystrokes);
    expect(breakdown.errorKeystrokes).toBe(neha.expected.errorKeystrokes);
    expect(breakdown.totalKeystrokes).toBe(neha.expected.totalKeystrokes);
    expect(breakdown.backspaces).toBe(neha.expected.backspaces);
    expect(breakdown.uncorrectedErrors).toBe(neha.expected.uncorrectedErrors);
    expect(breakdown.grossWpm).toBe(neha.expected.grossWpm);
    expect(breakdown.netWpm).toBe(neha.expected.netWpm);
    expect(breakdown.displayWpm).toBe(neha.expected.displayWpm);
    expect(breakdown.accuracy).toBe(neha.expected.accuracy);
    expect(breakdown.finishT).toBe(neha.expected.finishT);
    expect(breakdown.perSecond.length).toBeGreaterThan(30);
    expect(Object.keys(breakdown.keyStats).length).toBeGreaterThan(10);
  });

  it('enforces D4 stopOnError and allows Enter only in CODE mode', () => {
    const quoteState = createEngine('ab', { mode: 'QUOTES', stopOnError: true });
    expect(applyKey(quoteState, '\n', 100).reason).toBe('ENTER_CODE_ONLY');
    expect(applyKey(quoteState, 'z', 150)).toMatchObject({ accepted: true, correct: false });
    // Further printable keys blocked until Backspace
    expect(applyKey(quoteState, 'b', 200)).toMatchObject({ accepted: false, reason: 'STOP_ON_ERROR' });
    expect(applyKey(quoteState, 'Backspace', 250).accepted).toBe(true);
    expect(applyKey(quoteState, 'a', 300).correct).toBe(true);
    expect(applyKey(quoteState, 'b', 350).finished).toBe(true);
  });

  it('evaluates CODE mode vector with uncorrected error penalty when stopOnError=false', () => {
    const vec = vectorsFixture.vectors.find((v) => v.name === 'CodeModeStopOnErrorDisabled');
    const { state, breakdown } = evaluateKeys(vec.text, vec.keys, {
      mode: vec.mode,
      stopOnError: vec.stopOnError,
    });
    expect(state.finished).toBe(true);
    expect(breakdown.uncorrectedErrors).toBe(1); // 'x' vs 's' in 'const'
    expect(breakdown.netWpm).toBeLessThan(breakdown.grossWpm);
  });

  it('builds deterministic trackProfile in < 5 ms with launch/finish straights and <= 12 corners', () => {
    const sample =
      'Start easy on the main straightaway before hitting complex polymorphic synchronization primitives, regex lookaheads /(?=\\w+\\d{2,4})/, and jagged symbol clusters !== && || === across Sector Two, finishing cleanly onto the grid.';
    // Warm JIT once, then verify steady-state runtime < 5 ms for 400 chars
    buildTrackProfile(sample, 'CODE');
    const start = performance.now();
    const p1 = buildTrackProfile(sample, 'CODE');
    const elapsed = performance.now() - start;
    const p2 = buildTrackProfile(sample, 'CODE');

    expect(p1).toEqual(p2);
    expect(elapsed).toBeLessThan(5);
    expect(p1.version).toBe(1);
    expect(p1.totalChars).toBe(sample.length);
    expect(p1.segments[0].type).toBe('STRAIGHT');
    expect(p1.segments[0].to).toBeGreaterThanOrEqual(18);
    expect(p1.segments[p1.segments.length - 1].type).toBe('STRAIGHT');
    const corners = p1.segments.filter((s) => s.type !== 'STRAIGHT');
    expect(corners.length).toBeLessThanOrEqual(12);
    for (const c of corners) {
      expect(c.to - c.from).toBeGreaterThanOrEqual(8);
      expect(['L', 'R']).toContain(c.dir);
    }
  });

  it('replays keystrokes cleanly at arbitrary timestamps', () => {
    const text = 'hello world';
    const keys = text.split('').map((k, i) => ({ k, t: (i + 1) * 200 }));
    const timeline = buildReplayTimeline(text, keys, 'QUOTES', true);
    expect(timeline.events.length).toBe(11);
    const mid = evaluateReplayAt(text, keys, 1000, 'QUOTES', true);
    expect(mid.state.typed.length).toBe(5);
  });

  it('reasons dictionary translates every defined reason code', () => {
    for (const [code, label] of Object.entries(copy.reasons)) {
      expect(getReasonCopy(code)).toBe(label);
    }
  });
});
