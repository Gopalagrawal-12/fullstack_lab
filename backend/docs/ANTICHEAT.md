# Anti-Cheat Specification (`ANTICHEAT.md`)

`domain/anticheat/analyse.js` evaluates completed or partial keystroke streams purely:

| Signal | Type / Weight | Trigger | Guard / False-Positive Mitigation |
|---|---|---|---|
| `SPEED_CEILING` | Hard (`1.0`) | `netWpm > 220` OR 2s window `> 300 WPM` (`> 50` chars/2s) | Window rule applies only when `>= 20` keys in window |
| `PASTE` | Hard (`1.0`) | Explicit `paste` signal OR `> 20` chars with identical `t` | Identical-TS rule skipped on `COARSE_TIMER` |
| `LOW_VARIANCE` | `0.6` | Inter-key interval std-dev `< 12 ms` over `>= 50` keys | Excludes Backspace gaps `> 1 s`; skipped on `COARSE_TIMER` |
| `BLUR` | `0.4` | Character keys accepted strictly between `blur` and `focus` timestamps | Honest alt-tab with 0 keys during blur does NOT fire |
| `IMPOSSIBLE_FIRST_KEY` | `0.3` | `firstKeyMs < 120 ms` | Allows normal human reactions `>= 120 ms` |
| `SEQ_GAP` | `0.5` | Missing/duplicate/rate-violated batches | 2 s grace window before final evaluation |
| `CLOCK_TAMPER` | `0.5` | Batch timestamp violates D3 (`> +400ms` future or `> 3000ms` stale) | Accounts for network jitter via generous 3 s stale tolerance |

Runs flag when any hard rule triggers OR `weightedSum >= 0.8`.
`COARSE_TIMER`: >= 90% timestamps at 100 ms multiples skips `LOW_VARIANCE` and identical-timestamp `PASTE` (D18).
