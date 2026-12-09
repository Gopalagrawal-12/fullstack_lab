# TypeRace Backend (`backend/`)

Node.js 20+ / Express / Socket.IO v4 / MongoDB authoritative arena server for **TypeRace**. The server is the sole judge of typing progress, net WPM, accuracy, 3D `trackProfile` geometry, anti-cheat verification, and leaderboard standings.

## Core Design Principles
- **Layered architecture**: `routes -> controllers -> services -> repositories -> Mongoose models`, wired via a single composition root in [`src/container.js`](src/container.js).
- **Pure deterministic domain core (`src/domain/`)**: Zero I/O, zero `Date.now()`, zero `Math.random()`. Clocks and seeded RNGs are injected so live batches, final grading, offline replays, and frontend engine vectors yield identical numbers.
- **D1 Text Secrecy**: Text bodies are never exposed in REST list endpoints or room-state broadcasts. They are delivered via `race:start` 250 ms before `startAt` strictly to active racers (never to spectators, who receive character-free `trackProfile` via `race:track`).
- **Room & Difficulty Matchmaking**: Public Quick Race and private rooms support `mode` (`QUOTES`, `CODE`, `HINGLISH`, `NUMBERS`) and `difficulty` (`ANY`, `EASY`, `MEDIUM`, `HARD`), server-computed deterministically by `computeDifficulty` in [`src/domain/textRules.js`](src/domain/textRules.js).
- **Resilient Persistence & Graceful Shutdown**: Uses MongoDB transactions on replica sets (falling back to raceId-idempotent upserts on standalone instances) and notifies live sockets (`server:shutdown`) on exit.

## Tech Stack
- **Runtime & HTTP**: Node.js 20+, Express v4, Helmet, `cors`, `express-mongo-sanitize`, `express-rate-limit`, `cookie-parser`, Pino
- **Realtime**: Socket.IO v4 (`time:ping`/`time:pong` clock sync, 10 Hz delta progress ticker, per-socket token bucket rate limiting, 15 s disconnect grace)
- **Database & Validation**: MongoDB + Mongoose v8, Zod, `bcryptjs`, `jsonwebtoken` (rotating httpOnly refresh tokens with reuse detection)
- **Testing & Load Tools**: Vitest, Supertest, `mongodb-memory-server`, `socket.io-client`, Artillery (`loadtest/race.yml`)

## Folder Layout
```text
backend/
  src/
    config/         # Zod-validated env loader (env.js) and spec constants (constants.js)
    domain/         # Pure engine, scoring, breakdown, trackProfile, IST windows, anticheat
    models/         # Mongoose schemas & indexes (User, Text, Room, Race, Result, Flag, Keystroke, ...)
    repositories/   # Database queries & atomic/idempotent persistence helpers
    services/       # Business logic (auth, user, text, raceRead, result, leaderboard, ghost, admin, metrics)
    realtime/       # Socket.IO server, RoomStoreMemory, RoomManager, RaceRunner, ProgressTicker
    routes/         # Express routers under /api/v1
    controllers/    # Request parsing, service dispatch, envelope formatting
    middlewares/    # JWT auth, role checks, Zod validation, security, request-id, errors, rate limits
  scripts/          # Idempotent database seeder & human-cadence simulator
  loadtest/         # 50-racer benchmark (bot.js) and anti-cheat verification script (cheatbot.js)
  tests/            # Unit, integration, and shared JSON test vectors
  docs/             # Full engineering & viva documentation
```

## Environment Variables (`.env`)
Copy `.env.example` to `.env` before running locally. In production (`NODE_ENV=production`), `env.js` blocks boot if `JWT_ACCESS_SECRET` or `JWT_CLAIM_SECRET` starts with `dev_`.

| Variable | Description | Example / Default |
| --- | --- | --- |
| `NODE_ENV` | Runtime mode (`development` \| `test` \| `production`) | `development` |
| `PORT` | HTTP + Socket.IO listen port | `4000` |
| `MONGO_URI` | MongoDB connection string | `mongodb://127.0.0.1:27017/typerace` |
| `CLIENT_URL` | Comma-separated allowed CORS origins (trailing `/` stripped) | `http://localhost:5173` |
| `JWT_ACCESS_SECRET` | Secret for signing short-lived access JWTs (>= 16 chars) | *set strong secret* |
| `JWT_CLAIM_SECRET` | Secret for guest & claim tokens (>= 16 chars) | *set strong secret* |
| `ACCESS_TOKEN_TTL_SEC` | Access JWT lifetime in seconds | `900` |
| `GUEST_TOKEN_TTL_SEC` | Ephemeral guest JWT lifetime in seconds | `7200` |
| `REFRESH_TOKEN_TTL_DAYS` | Refresh token expiry in days | `14` |
| `BCRYPT_ROUNDS` | Bcrypt password hash cost factor | `10` |
| `LOG_LEVEL` | Pino log verbosity (`info`, `debug`, `warn`, `error`, `silent`) | `info` |
| `USE_MEMORY_DB` | Use in-memory MongoDB locally when no `mongod` is running | `false` |

## Setup & NPM Scripts
```bash
cd backend
cp .env.example .env
npm install
npm run seed          # Seeds sample texts, race history, and moderation queue idempotently
npm run dev           # Watch mode on http://localhost:4000
```

| Script | Purpose |
| --- | --- |
| `npm run dev` | Start dev server with `--watch` |
| `npm start` | Start production server (`node src/server.js`) |
| `npm run seed` / `npm run seed:reset` | Populate (or reset & repopulate) MongoDB data |
| `npm run verify` | Run ESLint + full Vitest unit & integration suite |
| `npm run test:coverage` | Run Vitest with V8 coverage across `src/domain/**` and `src/services/**` |
| `npm run loadtest` | Simulate 50 racers / 7 rooms + spectators and measure p95 latency |
| `npm run cheatbot` | Verify `SPEED_CEILING` + `LOW_VARIANCE` flagging and leaderboard exclusion |

## Production Notes
- `trust proxy` is enabled (`app.set('trust proxy', 1)`) in [`src/app.js`](src/app.js) for accurate client IPs behind reverse proxies such as Render or Railway.
- Refresh cookies automatically use `sameSite: 'none'`, `secure: true` in production to support cross-origin frontends (e.g., Vercel + Render).
- Health checks: `GET /api/v1/health` (liveness) and `GET /api/v1/ready` (MongoDB readiness).

## Documentation Index (`docs/`)
- [`docs/SPEC.md`](docs/SPEC.md) — Locked engineering decisions (`D1–D22`)
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — Module boundaries, race lifecycle, and concurrency invariants
- [`docs/DATA_MODEL.md`](docs/DATA_MODEL.md) — MongoDB collections, indexes, and TTL retention rules
- [`docs/API.md`](docs/API.md), [`docs/openapi.yaml`](docs/openapi.yaml), [`docs/postman_collection.json`](docs/postman_collection.json) — REST contracts
- [`docs/SOCKETS.md`](docs/SOCKETS.md) — Socket.IO events, acknowledgments, and rate limits
- [`docs/SCORING.md`](docs/SCORING.md) · [`docs/TRACKPROFILE.md`](docs/TRACKPROFILE.md) · [`docs/ANTICHEAT.md`](docs/ANTICHEAT.md) — Domain math, telemetry, and detection thresholds
- [`docs/TESTING.md`](docs/TESTING.md) · [`docs/FEATURE_CHECKLIST.md`](docs/FEATURE_CHECKLIST.md) · [`docs/KNOWN_LIMITATIONS.md`](docs/KNOWN_LIMITATIONS.md) · [`docs/VIVA_NOTES.md`](docs/VIVA_NOTES.md)
