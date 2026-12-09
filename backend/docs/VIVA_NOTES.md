# Viva Notes (`VIVA_NOTES.md`)

## P0 — Scaffold, Env Validation & Graceful Shutdown
- **What**: `package.json`, `env.js` (Zod boot validation), `constants.js`, `logger.js` (Pino redaction), `app.js`/`server.js` split, `/api/v1/health`, `/api/v1/ready`, MongoDB lifecycle.
- **Why**: Separating `app.js` from `server.js` lets Supertest integration tests run against Express without binding TCP ports, while validating `env` at boot prevents silent misconfiguration in production.
- **Likely Examiner Questions**:
  1. *Why put all thresholds in `constants.js` instead of inside domain functions?* So tuning anti-cheat or matchmaking rules requires changing one documented config entry, and tests can inspect or override thresholds cleanly.
  2. *How do `/health` and `/ready` differ?* `/health` checks process liveness (`200`), whereas `/ready` verifies `mongoose.connection.readyState === 1` (`503` if disconnected).
  3. *Why redact `authorization` and `cookie` headers in Pino?* Prevents JWTs and refresh cookies from leaking into server log files.

## P1 — Foundations (Errors, Validation, Security & Pagination)
- **What**: `errorCodes.js`, `AppError.js`, `asyncHandler.js`, `response.js`, `requestId.js`, `validate.js`, `error.js`, `rateLimit.js`, `security.js`.
- **Why**: Centralizing Zod parsing and error serialization guarantees every endpoint strips unknown keys, rejects non-whitelisted sort fields, caps pagination at 100, and never leaks stack traces or raw Mongo driver messages.
- **Likely Examiner Questions**:
  1. *Why whitelist `sort` fields in `parsePagination`?* Passing unvalidated query strings to `.sort()` lets attackers trigger expensive unindexed collection scans or object injection.
  2. *How does `errorMiddleware` handle unexpected exceptions vs `AppError`?* `AppError` instances pass through their typed `code`, `httpStatus`, and `details`; unknown errors log internally via `req.log` and return a generic `500 UNKNOWN` payload.
  3. *Why use `express-mongo-sanitize` alongside Zod?* Zod already strips unknown fields on validated routes, and `mongo-sanitize` provides defense-in-depth by stripping `$` and `.` keys globally.

## P2 — Auth, Refresh Rotation & User Profiles
- **What**: `User`, `RefreshToken`, `ClaimToken` models; `userRepo`, `tokenRepo`; `authService`, `userService`; `auth` & `requireRole` middlewares; `/api/v1/auth/*` and `/api/v1/users/*`.
- **Why**: Hashing opaque refresh tokens and tracking `familyId` enables instant reuse detection — if an attacker replays an already-rotated cookie, the entire token family is revoked immediately. Guest sessions remain stateless JWTs (`GUEST`) blocked via `403 GUEST_NOT_ALLOWED`.
- **Likely Examiner Questions**:
  1. *Why check `user.isBanned` in `authMiddleware` on every request instead of trusting the JWT until expiry?* A 15-minute access JWT would otherwise let a newly banned user keep calling REST endpoints until expiry.
  2. *How does `consumeClaim` prevent double-claiming a guest race?* It uses an atomic `findOneAndUpdate({ tokenHash, claimedAt: null, expiresAt: { $gt: now } })` so only the first request succeeds.
  3. *Why keep login error messages identical for unknown email and wrong password?* To prevent user/email enumeration attacks.

## P3 — Text Normalization, Difficulty & D1 Metadata Isolation
- **What**: `domain/textRules.js` (pure NFC/ASCII normalization, SHA-256 hash, difficulty formula), `models/Text.js`, `repositories/textRepo.js`, `services/textService.js`, `routes/text.routes.js`.
- **Why**: Computing `length`, `bodyHash`, and `difficulty` server-side prevents client spoofing; `listActiveMetadata` explicitly projects `-body -bodyHash` so D1 text secrecy holds even if a serializer changes.
- **Likely Examiner Questions**:
  1. *Why convert smart quotes and em-dashes instead of rejecting them?* Pasting quotes from editors or articles frequently contains curly quotes (`“`/`’`); normalizing to ASCII prevents frustrating false rejections while keeping physical keyboard typing strictly ASCII.
  2. *How is difficulty computed without ML or external APIs?* A deterministic weighted score (`0.45` symbols/digits + `0.25` uppercase/shift + `0.20` avg word length + `0.10` code newlines).
  3. *Why does `GET /texts` exclude `PENDING` and `DISABLED` texts?* Only steward-approved `ACTIVE` texts may be raced or previewed in Practice.

## P4 — Pure Domain Core (Engine, Scoring, Breakdown, TrackProfile & Anti-Cheat)
- **What**: `keyboardLayout.js`, `typingEngine.js`, `scoring.js`, `breakdown.js`, `trackProfile.js`, `timeWindows.js`, `anticheat/{signals,analyse}.js`, `simulateHuman.js`.
- **Why**: Keeping the entire scoring, telemetry, and anti-cheat core free of I/O, clocks, and `Math.random()` makes it 100% deterministic and reproducible across live progress ticks, final grading, offline replays, and shared client vectors.
- **Likely Examiner Questions**:
  1. *Why can't the track profile change my score?* Because `trackProfile` is strictly presentation metadata derived from lexical ergonomics (`D21`) for the client's 3D circuit; `scoring.js` and `typingEngine.js` compute WPM, accuracy, and placement exclusively from keystrokes and `finishT`.
  2. *Why guard the 300 WPM 2-second window check with `>= 20` keys?* A 3-character burst like `"12 "` in 150ms mathematically exceeds 300 WPM instantaneously; requiring 20 keys eliminates short-burst false positives.
  3. *Why exclude `Backspace` pauses `> 1 s` from `LOW_VARIANCE`?* Pauses to notice and fix a typo distort standard deviation; checking steady forward typing intervals accurately exposes robotic 30 ms bot pacing.

## P5 — Realtime Core, RoomStore & State Machine
- **What**: `Room.js`, `roomRepo.js`, `roomStore.memory.js`, `rateLimiter.js`, `roomManager.js`, `socket.js`, `handlers/{time,room,host}.js`, `routes/room.routes.js`.
- **Why**: Isolating room storage behind `roomStore` lets Redis swap in later; keeping matchmaking seat reservation synchronous with zero `await` between check and push prevents race conditions on the Node single thread; keeping `time:ping` synchronous keeps clock offset RTT noise minimal.
- **Likely Examiner Questions**:
  1. *Why put no `await` inside `quickRace()` seat reservation?* Any `await` yields to the event loop, allowing two concurrent `room:quick` callers to both observe `participants.length === 7` and overfill an 8-seat room.
  2. *How do you enforce room state transitions?* `transitionRoomStatus(room, next)` checks an explicit `LEGAL_TRANSITIONS` map and throws `409 CONFLICT` on invalid jumps.
  3. *What happens to timers when the last player leaves a room?* `destroyRoomIfEmpty()` calls `clearRoomTimers(room)` and deletes it from `roomStore`, preventing timer/memory leaks.

## P6 — Race Pipeline, Ghosts, Reconnect & Idempotent Persistence
- **What**: `Race`, `Result`, `Keystroke`, `PersonalBest`, `KeyStat`, `Flag` models & repos; `persistenceTx.js`; `ghostService.js`; `metricsService.js`; `resultService.js`; `progressTicker.js`; `raceRunner.js`; `handlers/{race,practice}.js`.
- **Why**: Replaying the deduplicated keystream at finish ensures live ticks and final official numbers come from the exact same pure engine. Using `ObjectId` generated at race start with `$setOnInsert` / replica-set transactions guarantees persistence is safe to retry.
- **Likely Examiner Questions**:
  1. *Why encode keystrokes as `[[charCode, tMs]]` with `-1`/`-2` for Backspace/Enter?* Cuts MongoDB document size by ~65% compared to `{ k, t }` object arrays while keeping full offline replay fidelity.
  2. *How does D17 keystroke TTL protect PB and flagged runs?* Non-PB/clean keystrokes expire in 30 days (`expiresAt`), while PB, `topRun`, and `OPEN` flag keystrokes set `expiresAt: null` until superseded or resolved.
  3. *How are out-of-order keystroke batches handled?* `ingestKeysBatch` buffers future `seq` packets in `pendingBatches` and drains contiguous `expectedSeq` packets in order, waiting up to `FINAL_SEQ_WAIT_MS` (2 s) before grading.

## P7 — Read APIs, Breakdown Privacy & D10 Leaderboards
- **What**: `raceReadService`, `leaderboardService`, `raceController`, `leaderboardController`, `/api/v1/races/*`, `/api/v1/leaderboard/*`, `/api/v1/home/summary`, and `MIN_WEAK_KEY_PRESSES` filtering.
- **Why**: Denormalizing `Result` documents with compound indexes allows MongoDB aggregation pipelines to enforce the 10-clean-race threshold and IST daily/weekly windows quickly, cached for 30 s and invalidated immediately on new results/flags.
- **Likely Examiner Questions**:
  1. *How do you prevent non-owners from viewing another racer's anti-cheat reasons or breakdown?* `raceReadService` checks `isOwner || isAdmin` per participant row and omits `reasons`/`breakdown` for all other callers.
  2. *Why filter keys with `< 15` presses on `/users/me/weak-keys`?* Small sample sizes produce noisy 50–100% error spikes that mislead typists on the heatmap.
  3. *Why invalidate the 30 s leaderboard cache on finish/flag/ban?* Ensures immediate consistency after steward rulings or new personal records while absorbing read spikes on Home polling.

## P8 — Admin Stewards Moderation, Flag Side Effects & Metrics
- **What**: `adminService.js`, `adminController.js`, `admin.routes.js` covering texts queue/CRUD, flag inquiry detail (`text`, `keys`, `trackProfile`, `breakdown`), `CONFIRM`/`DISMISS` flag side effects, user bans with live socket kick, live rooms, and `perf_hooks` metrics.
- **Why**: Dismissing a flag must cleanly restore the racer's `Result`, `PersonalBest`, `Text.topRun`, `KeyStat`, `User.stats`, and leaderboard eligibility inside one atomic/idempotent sequence, while confirming + banning disconnects active sockets immediately.
- **Likely Examiner Questions**:
  1. *What prevents an admin from locking the system out of moderation?* `setUserBan` enforces both `SELF_BAN_FORBIDDEN` and `LAST_ADMIN_FORBIDDEN` (`countActiveAdmins() <= 1`).
  2. *What happens to `Keystroke` TTL when a flag is resolved?* Confirming sets `expiresAt` to 30 days (no longer open); dismissing sets `expiresAt` to `null` if the run became a `PersonalBest` or 30 days otherwise.
  3. *How is live event loop delay measured?* `perf_hooks.monitorEventLoopDelay({ resolution: 20 })` tracks blocking latency in nanoseconds without third-party APM agents.

## P9 — Seed, Load Test, CheatBot & OpenAPI/Postman
- **What**: `scripts/seedTexts.js` (60 ACTIVE + 3 PENDING texts), `scripts/seed.js` (10 users, 63 texts, 155+ races via `simulateHuman`, 2 `OPEN` flags), `loadtest/bot.js` (50 racers / 7 rooms + 2 spectators), `loadtest/cheatbot.js`, `loadtest/race.yml`, `docs/openapi.yaml`, `docs/postman_collection.json`.
- **Why**: Proves end-to-end persistence and realism using the exact typing engine, anti-cheat, and track profile pipeline rather than synthetic database rows, while verifying Socket.io latency stays under 150 ms p95 with zero spectator leaks or orphan rooms.
- **Likely Examiner Questions**:
  1. *Why generate seeded race results via `simulateHuman` + `typingEngine` instead of inserting fake WPM numbers?* Ensures every seeded result, breakdown, `PersonalBest`, `KeyStat`, and `Flag` is mathematically consistent with stored keystrokes and offline replay.
  2. *How do you keep `npm run seed` idempotent?* Fixed `bodyHash` on texts, `usernameLower`/`email` lookup on users, deterministic `seedKey` on seeded races, and upsert guards on flags and personal bests.
  3. *What did the 50-racer / 7-room load test catch during development?* Initially sharing one `hostSock` caused idle-timeout disconnects on earlier rooms while waiting for the 7th room to start; giving each room its own dedicated host/racer group verified clean concurrent scaling at `< 150 ms` p95 latency and 0 orphan rooms.

## P10 — Hardening, Full Matrix Verification & Full-Stack Sync
- **What**: `tests/integration/p10.matrix.test.js`, complete `docs/{API,SOCKETS,TESTING,FEATURE_CHECKLIST,ARCHITECTURE}.md`, client `Practice.jsx` + `typingEngine.js` (`CODE` auto-indent) vector alignment, and root `README.md`.
- **Why**: Verifies edge cases (`+5 min` wrong clock offset sync within `+-50 ms`, solo public ghost fallback, 15 s disconnect grace/reconnect vs expiry DNF, `120 s`/`300 s` end caps, REST 4xx guards) and confirms `client/` and `backend/` share identical vectors and wire contracts.
- **Likely Examiner Questions**:
  1. *Why can't the track profile change my score?* Under D21, `buildTrackProfile` is strictly presentation telemetry (`difficulty`, corner geometry, zero text chars); `typingEngine.js` and `scoring.js` ignore it completely so WPM, accuracy, and ranking depend solely on verified keystroke timing and correctness.
  2. *How does a client with a 5-minute wrong local clock still launch at the exact same millisecond as everyone else?* `useClockSync` exchanges 5 `time:ping`/`time:pong` packets, discards high-RTT outliers (`> 2x` median), computes `offset = serverNow - (t0 + rtt/2)`, and compares `startAt` against `serverNow()`.
  3. *How did syncing vectors catch a frontend/backend engine mismatch?* Running `npm run sync:vectors` in `client/` tested `backend/tests/vectors/engine.json` directly against `client/src/engine/typingEngine.js`, surfacing and fixing `'Enter'` auto-indentation over leading spaces in `CODE` mode.
