# Backend Testing Guide & Matrix (`TESTING.md`)

## Running Tests
```bash
cd backend
npm test              # Runs full Vitest suite (unit + MongoMemoryServer + Socket.io integration)
npm run test:coverage # Runs Vitest with @vitest/coverage-v8 on src/domain/** & src/services/**
npm run verify        # Runs eslint + vitest suite
```
> **Note on Windows sandbox**: Binding `127.0.0.1` ephemeral ports in `supertest`, `socket.io-client`, and `mongodb-memory-server` requires loopback socket permission (`BypassSandbox: true` in agentic runners, unrestricted locally).

## Test Suites
- **Unit (`tests/unit/`)**:
  - `p0.test.js`: Health and readiness HTTP wiring.
  - `p1.test.js`: `AppError`, central error handler normalization, pagination & sort whitelisting.
  - `p3.textRules.test.js`: Smart quote/dash NFC normalization, printable ASCII rules, difficulty scoring.
  - `p4.domain.test.js`: `typingEngine` (`Neha` 230/9/239 -> `67.98` gross / `68` net / `96.2%` / `40.6s`, `CodeModeStopOnErrorDisabled`, `CodeAutoIndent`, `ZeroKeystrokeDNF`), deterministic `trackProfile` (`< 5 ms` for 400 chars, zero characters leaked, launch/finish straights, hysteresis, max 12 corners), `timeWindows` IST daily/weekly rollover, anti-cheat signals (`honest 60/150 WPM`, `honest blur`, `400 WPM bot`, `paste`, `clock tamper`, `coarse timer`).
  - `p5.stateMachine.test.js`: Room state transitions (`WAITING -> COUNTDOWN -> RUNNING -> FINISHED -> WAITING`) and illegal transition rejection.
- **Integration (`tests/integration/` — real Express + Mongoose + Socket.IO)**:
  - `p2.auth.test.js`: Register, masked login errors, refresh token rotation & reuse family revocation, guest claim flow.
  - `p3.texts.test.js`: Text submission `PENDING` workflow, duplicate hash `CONFLICT`, `GET /texts` `ACTIVE`-only metadata secrecy (`D1`).
  - `p5.realtime.test.js`: Unauthenticated handshake block, `time:ping`, `auth:renew`, private room host settings/kick/cleanup.
  - `p6.racePipeline.test.js`: Multi-racer + spectator full race, `D1`/`D21` text secrecy scan across all spectator/countdown events, `seq` batch reordering, offline replay equality with persisted `breakdown`, guest claim persistence, and bot `practice:start` flagging + `OPEN` flag creation.
  - `p7.readApis.test.js`: `breakdown` owner/admin privacy, replay `trackProfile` delivery, `D10` 10-clean-race leaderboard threshold, `MIN_WEAK_KEY_PRESSES` filtering.
  - `p8.admin.test.js`: Non-admin `403`, `SELF_BAN_FORBIDDEN` & `LAST_ADMIN_FORBIDDEN`, live socket ban kick, flag `DISMISS` restoring `User.stats`, `PersonalBest`, and `Leaderboard`.
  - `p9.seedAndLoad.test.js`: Idempotent seed (`63` texts, `10` users, `155+` races, `2` OPEN flags), `cheatbot` flagging & leaderboard exclusion, 50-racer / 7-room load test (`< 150 ms` p95 latency, `0` spectator text leaks, `0` orphan rooms).
  - `p10.matrix.test.js`: `+5 min` wrong-clock offset sync within `+-50 ms`, solo public racer ghost fallback (`vsGhost`), disconnect/rejoin within `15s` + DNF after grace expiry, `RACE_END_AFTER_FIRST_MS`, `RACE_HARD_CAP_MS`, oversized batch strike rejection, and REST `400/401/403/404` responses.
