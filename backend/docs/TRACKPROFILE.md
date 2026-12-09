# Track Profile (`TRACKPROFILE.md`)

## Purpose (D21)
`domain/trackProfile.js` builds a deterministic 3D circuit difficulty map from `(text, mode)` containing **only** numeric boundaries, segment types, difficulty scores, and L/R turn directions — zero text characters or words.

## Word Difficulty Formula
For each word (or identifier/symbol cluster in `CODE` mode; leading indentation = `0.05`):
```
raw = 0.20 * min(1, len / 12)
    + 0.18 * offHomeRowRatio
    + 0.16 * pinkyRatio
    + 0.22 * shiftOrSymbolOrDigitRatio
    + 0.12 * sameFingerBigramRatio
    + 0.07 * sameHandBigramRatio
    + 0.05 * doubledLetterRatio
```
Using `keyboardLayout.js`.

## Smoothing & Segmentation Rules
1. 3-word moving average smoothing.
2. Hysteresis classification (`HYSTERESIS = 0.03`): `>= 0.35` `KINK`, `>= 0.55` `CORNER`, `>= 0.75` `HAIRPIN`.
3. First `18` chars (launch straight) and last `10` chars (finish straight) are always `STRAIGHT`.
4. Corners separated by `< 6` chars are merged; corners `< 8` chars are dropped; capped at `12` hardest corners.
5. `dir` alternates `'L'` / `'R'` using a mulberry32 PRNG seeded from the text hash.
6. `hash` = 16-char SHA-256 digest of `{ version, totalChars, segments }`.
