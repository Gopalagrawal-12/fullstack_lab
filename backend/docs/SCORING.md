# Scoring & Breakdown (`SCORING.md`)

## Formulas (D7)
- `minutes = finishT / 60000`
- `grossWpm = (typedChars / 5) / minutes`
- `netWpm = Math.max(0, grossWpm - uncorrectedErrors / minutes)`
- `accuracy = (correctKeystrokes / totalKeystrokes) * 100` (Backspace excluded from `totalKeystrokes`; corrected mistakes remain counted in `errorKeystrokes` and `totalKeystrokes`)
- Zero time or zero keystrokes produces `dnf: true`, `netWpm: 0`, `accuracy: 0`.
- Raw floats are stored; presentation rounds `netWpm` to integer and `accuracy` to 1 decimal.

## Neha Reference Vector
- Text length: `230` chars (`typedChars = 230`, `uncorrectedErrors = 0`)
- Keystrokes: `230` correct + `9` wrong (corrected via `9` Backspaces) = `239` `totalKeystrokes`
- Finish time: `finishT = 40600` ms (`0.676667` min)
- `grossWpm = (230 / 5) / (40600 / 60000) = 67.9803` -> `67.98`
- `netWpm = 67.98` (display: `68`)
- `accuracy = (230 / 239) * 100 = 96.234` -> `96.2%`

## Breakdown Fields (D22)
`{ grossWpm, netWpm, typedChars, totalKeystrokes, correctKeystrokes, errorKeystrokes, uncorrectedErrors, backspaces, finishT, firstKeyMs, intervalMeanMs, intervalStdMs, peakWindowWpm, perSecond, keyStats }`.
`peakWindowWpm` uses the same 2-second sliding window as `SPEED_CEILING`.
