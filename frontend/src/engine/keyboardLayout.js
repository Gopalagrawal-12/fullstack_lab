/**
 * Standard US QWERTY keyboard layout & finger telemetry metadata.
 * Used identically by KeyboardHeatmap and domain/trackProfile.
 */

/**
 * @typedef {{
 *   key: string,
 *   shiftKey?: string,
 *   row: number,
 *   col: number,
 *   width?: number,
 *   hand: 'L' | 'R',
 *   finger: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7,
 *   homeRow: boolean,
 *   pinky: boolean,
 *   label?: string,
 * }} KeyDef
 */

/** @type {KeyDef[][]} */
export const QWERTY_ROWS = [
  [
    { key: '`', shiftKey: '~', row: 0, col: 0, hand: 'L', finger: 0, homeRow: false, pinky: true },
    { key: '1', shiftKey: '!', row: 0, col: 1, hand: 'L', finger: 0, homeRow: false, pinky: true },
    { key: '2', shiftKey: '@', row: 0, col: 2, hand: 'L', finger: 1, homeRow: false, pinky: false },
    { key: '3', shiftKey: '#', row: 0, col: 3, hand: 'L', finger: 2, homeRow: false, pinky: false },
    { key: '4', shiftKey: '$', row: 0, col: 4, hand: 'L', finger: 3, homeRow: false, pinky: false },
    { key: '5', shiftKey: '%', row: 0, col: 5, hand: 'L', finger: 3, homeRow: false, pinky: false },
    { key: '6', shiftKey: '^', row: 0, col: 6, hand: 'R', finger: 4, homeRow: false, pinky: false },
    { key: '7', shiftKey: '&', row: 0, col: 7, hand: 'R', finger: 4, homeRow: false, pinky: false },
    { key: '8', shiftKey: '*', row: 0, col: 8, hand: 'R', finger: 5, homeRow: false, pinky: false },
    { key: '9', shiftKey: '(', row: 0, col: 9, hand: 'R', finger: 6, homeRow: false, pinky: false },
    { key: '0', shiftKey: ')', row: 0, col: 10, hand: 'R', finger: 7, homeRow: false, pinky: true },
    { key: '-', shiftKey: '_', row: 0, col: 11, hand: 'R', finger: 7, homeRow: false, pinky: true },
    { key: '=', shiftKey: '+', row: 0, col: 12, hand: 'R', finger: 7, homeRow: false, pinky: true },
  ],
  [
    { key: 'q', shiftKey: 'Q', row: 1, col: 0, hand: 'L', finger: 0, homeRow: false, pinky: true },
    { key: 'w', shiftKey: 'W', row: 1, col: 1, hand: 'L', finger: 1, homeRow: false, pinky: false },
    { key: 'e', shiftKey: 'E', row: 1, col: 2, hand: 'L', finger: 2, homeRow: false, pinky: false },
    { key: 'r', shiftKey: 'R', row: 1, col: 3, hand: 'L', finger: 3, homeRow: false, pinky: false },
    { key: 't', shiftKey: 'T', row: 1, col: 4, hand: 'L', finger: 3, homeRow: false, pinky: false },
    { key: 'y', shiftKey: 'Y', row: 1, col: 5, hand: 'R', finger: 4, homeRow: false, pinky: false },
    { key: 'u', shiftKey: 'U', row: 1, col: 6, hand: 'R', finger: 4, homeRow: false, pinky: false },
    { key: 'i', shiftKey: 'I', row: 1, col: 7, hand: 'R', finger: 5, homeRow: false, pinky: false },
    { key: 'o', shiftKey: 'O', row: 1, col: 8, hand: 'R', finger: 6, homeRow: false, pinky: false },
    { key: 'p', shiftKey: 'P', row: 1, col: 9, hand: 'R', finger: 7, homeRow: false, pinky: true },
    { key: '[', shiftKey: '{', row: 1, col: 10, hand: 'R', finger: 7, homeRow: false, pinky: true },
    { key: ']', shiftKey: '}', row: 1, col: 11, hand: 'R', finger: 7, homeRow: false, pinky: true },
    { key: '\\', shiftKey: '|', row: 1, col: 12, hand: 'R', finger: 7, homeRow: false, pinky: true },
  ],
  [
    { key: 'a', shiftKey: 'A', row: 2, col: 0, hand: 'L', finger: 0, homeRow: true, pinky: true },
    { key: 's', shiftKey: 'S', row: 2, col: 1, hand: 'L', finger: 1, homeRow: true, pinky: false },
    { key: 'd', shiftKey: 'D', row: 2, col: 2, hand: 'L', finger: 2, homeRow: true, pinky: false },
    { key: 'f', shiftKey: 'F', row: 2, col: 3, hand: 'L', finger: 3, homeRow: true, pinky: false },
    { key: 'g', shiftKey: 'G', row: 2, col: 4, hand: 'L', finger: 3, homeRow: true, pinky: false },
    { key: 'h', shiftKey: 'H', row: 2, col: 5, hand: 'R', finger: 4, homeRow: true, pinky: false },
    { key: 'j', shiftKey: 'J', row: 2, col: 6, hand: 'R', finger: 4, homeRow: true, pinky: false },
    { key: 'k', shiftKey: 'K', row: 2, col: 7, hand: 'R', finger: 5, homeRow: true, pinky: false },
    { key: 'l', shiftKey: 'L', row: 2, col: 8, hand: 'R', finger: 6, homeRow: true, pinky: false },
    { key: ';', shiftKey: ':', row: 2, col: 9, hand: 'R', finger: 7, homeRow: true, pinky: true },
    { key: "'", shiftKey: '"', row: 2, col: 10, hand: 'R', finger: 7, homeRow: true, pinky: true },
  ],
  [
    { key: 'z', shiftKey: 'Z', row: 3, col: 0, hand: 'L', finger: 0, homeRow: false, pinky: true },
    { key: 'x', shiftKey: 'X', row: 3, col: 1, hand: 'L', finger: 1, homeRow: false, pinky: false },
    { key: 'c', shiftKey: 'C', row: 3, col: 2, hand: 'L', finger: 2, homeRow: false, pinky: false },
    { key: 'v', shiftKey: 'V', row: 3, col: 3, hand: 'L', finger: 3, homeRow: false, pinky: false },
    { key: 'b', shiftKey: 'B', row: 3, col: 4, hand: 'L', finger: 3, homeRow: false, pinky: false },
    { key: 'n', shiftKey: 'N', row: 3, col: 5, hand: 'R', finger: 4, homeRow: false, pinky: false },
    { key: 'm', shiftKey: 'M', row: 3, col: 6, hand: 'R', finger: 4, homeRow: false, pinky: false },
    { key: ',', shiftKey: '<', row: 3, col: 7, hand: 'R', finger: 5, homeRow: false, pinky: false },
    { key: '.', shiftKey: '>', row: 3, col: 8, hand: 'R', finger: 6, homeRow: false, pinky: false },
    { key: '/', shiftKey: '?', row: 3, col: 9, hand: 'R', finger: 7, homeRow: false, pinky: true },
  ],
];

/** @type {Map<string, KeyDef & { shifted: boolean }>} */
export const CHAR_TO_KEY = new Map();

for (const row of QWERTY_ROWS) {
  for (const def of row) {
    CHAR_TO_KEY.set(def.key, { ...def, shifted: false });
    if (def.shiftKey) {
      CHAR_TO_KEY.set(def.shiftKey, { ...def, shifted: true });
    }
  }
}

CHAR_TO_KEY.set(' ', {
  key: ' ',
  row: 4,
  col: 4,
  hand: 'R',
  finger: 4,
  homeRow: true,
  pinky: false,
  shifted: false,
  label: 'SPACE',
});
CHAR_TO_KEY.set('\n', {
  key: '\n',
  row: 2,
  col: 11,
  hand: 'R',
  finger: 7,
  homeRow: true,
  pinky: true,
  shifted: false,
  label: 'ENTER',
});

/**
 * Normalize a character to its physical base key for heatmap aggregation.
 * @param {string} ch
 * @returns {string}
 */
export function normalizePhysicalKey(ch) {
  if (ch === ' ') return ' ';
  if (ch === '\n') return 'Enter';
  const meta = CHAR_TO_KEY.get(ch);
  return meta ? meta.key : ch.toLowerCase();
}
