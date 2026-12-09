# TypeRace Backend Specification (`SPEC.md`)

Locked architectural decisions **D1–D22** and scoring formulas:
- **D1**: Text body never exposed before `race:start` (emitted `TEXT_LEAD_MS=250` before `startAt`, racers only, never spectators).
- **D2**: Ghosts are server-driven; synthetic pace bot used when no PB/topRun exists.
- **D3**: Monotonic keystroke `t` relative to `startAt`; `CLOCK_FUTURE_TOLERANCE_MS=400`, `CLOCK_STALE_TOLERANCE_MS=3000`.
- **D4**: `stopOnError=true` default (practice may disable); position = correct prefix length.
- **D5**: Single NFC printable char, `Backspace`, `Enter` (`CODE` mode only, auto-indents leading spaces).
- **D6**: Place order = ascending verified `finishT`, then DNF by progress desc; flagged racers keep displayed place with badge, excluded from boards/PB/topRun.
- **D7**: `grossWpm = (typedChars/5)/minutes`; `netWpm = max(0, grossWpm - uncorrectedErrors/minutes)`; `accuracy = correctKeystrokes/totalKeystrokes*100`.
- **D8**: Practice uses `PRACTICE` room type (`PRACTICE_COUNTDOWN_MS=3000`), full anti-cheat & stats eligibility.
- **D9**: `Asia/Kolkata` (IST) daily/weekly boundaries (Monday 00:00 IST), 30s memory leaderboard cache.
- **D10**: Leaderboard requires >= 10 unflagged finished races in mode; tie-break accuracy desc, achievedAt asc.
- **D11**: Public rooms max 8, 10s wait after 2nd racer, ghost fallback if alone (`vsGhost`).
- **D12**: Race ends on all done, `RACE_END_AFTER_FIRST_MS=120000`, or `RACE_HARD_CAP_MS=300000`; 2s seq settle wait; 8s results window.
- **D13**: 15s disconnect grace (`DISCONNECT_GRACE_MS=15000`); reconnect restores position/seq; second connection takes over.
- **D14**: `GUEST` JWT (2h), sanitized nickname, single-use 24h `claimToken`, 403 `GUEST_NOT_ALLOWED` on restricted routes.
- **D15**: Admins cannot race, self-ban, or ban/demote last admin; banning revokes refresh tokens & disconnects sockets.
- **D16**: Access JWT 15m; rotated opaque httpOnly refresh cookie with reuse family revocation; `auth:expiring` + `auth:renew`.
- **D17**: Keystrokes TTL 30d (`expiresAt = null` while PB, topRun, or OPEN flag).
- **D18**: `COARSE_TIMER` (>=90% multiples of 100ms) skips `LOW_VARIANCE` & identical-TS `PASTE`.
- **D19**: Client `paste` = hard flag; `blur` counts only if progress increased while blurred.
- **D20**: Mobile/IME multi-char batches rejected as invalid.
- **D21**: Deterministic `trackProfile` cached on race, sent in `race:start` & `race:track` (zero characters).
- **D22**: Reproducible `breakdown` persisted & returned to owner/ADMIN and privately in `race:result`.
