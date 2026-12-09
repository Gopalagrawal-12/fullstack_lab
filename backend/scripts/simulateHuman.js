/**
 * Seeded human keystroke simulator (log-normal-ish inter-key intervals + realistic errors & Backspaces).
 * Pure: no Math.random(), no Date.now(). Used in anti-cheat tests and scripts/seed.js.
 */

export function createSeededRng(seed = 1337) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normalSample(rng) {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/**
 * Generate a realistic keystroke sequence `{ k, t }[]` for a target text and WPM.
 */
export function simulateHuman({
  text,
  mode = 'QUOTES',
  targetWpm = 75,
  errorRate = 0.03,
  seed = 42,
  startDelayMs = 280,
}) {
  const rng = createSeededRng(seed);
  const meanIntervalMs = 60_000 / Math.max(20, targetWpm * 5);
  const keys = [];
  let t = startDelayMs;
  let i = 0;

  while (i < text.length) {
    const ch = text[i];
    // Skip leading indentation spaces immediately after newline in CODE mode (D5 auto-indent)
    if (mode === 'CODE' && i > 0 && text[i - 1] === '\n' && ch === ' ') {
      while (i < text.length && text[i] === ' ') i += 1;
      continue;
    }

    const jitter = Math.exp(0.28 * normalSample(rng));
    const wordBoundaryPause = ch === ' ' ? meanIntervalMs * 0.2 : 0;
    t += Math.max(22, Math.round(meanIntervalMs * jitter + wordBoundaryPause));

    if (rng() < errorRate && ch !== '\n') {
      const wrong = ch === 'x' ? 'z' : 'x';
      keys.push({ k: wrong, t });
      t += Math.max(45, Math.round(meanIntervalMs * 1.15));
      keys.push({ k: 'Backspace', t });
      t += Math.max(35, Math.round(meanIntervalMs * 0.85));
    }

    keys.push({ k: ch === '\n' ? 'Enter' : ch, t });
    i += 1;
  }

  return keys;
}
