# TypeRace — PS 03 | Team <Team Name>

A real-time multiplayer typing arena built with **"The Pit Wall"** motorsport telemetry design: authoritative server-side keystroke replay, clock-synchronized gantry start lights, procedural 3D circuit geometry + multi-car 2D track, anti-cheat flag inquiry, and driver stats.

## Team
| Name | Roll No. | GitHub | Primary responsibility |
|------|----------|--------|------------------------|
| `<Member 1>` | `<Roll No.>` | `<@github>` | Frontend UI, 3D/2D Track & Typing Cockpit |
| `<Member 2>` | `<Roll No.>` | `<@github>` | Backend REST API, Socket.IO Arena & Anti-Cheat |
| `<Member 3>` | `<Roll No.>` | `<@github>` | Domain Engine, Testing & Documentation |

## Live Links
- Frontend: `http://localhost:5173` *(update with deployed URL if hosted)*
- Backend : `http://localhost:4000/api/v1` *(update with deployed URL if hosted)*
- Demo video: `<Add demo video link>`

## Tech Stack
- **Frontend (`frontend/`)**: React 18, Vite 6, React Router v6, Zustand v5, Socket.IO Client v4, Tailwind CSS v3, Three.js, Framer Motion, Zod, Web Audio API, Vitest, Testing Library, Playwright, axe-core
- **Backend (`backend/`)**: Node.js 20+, Express v4, Socket.IO v4, MongoDB (Mongoose v8), Zod, JWT (`jsonwebtoken`), `bcryptjs`, Helmet, `express-mongo-sanitize`, `express-rate-limit`, Pino, Vitest, Supertest, `mongodb-memory-server`

## Features
- [x] **P0 Auth & Sessions**: Register, login (masked errors), rotating httpOnly refresh tokens with reuse detection, ephemeral Guest mode (`claimToken` upgrade within 24h), and role guards (`RACER`, `ADMIN`, `GUEST`).
- [x] **P0 Matchmaking & Private Rooms**: Quick Race by mode & difficulty (`ANY`/`EASY`/`MEDIUM`/`HARD`), 10s wait fallback to server-driven ghost, private 6-char room codes, host controls (mode, difficulty, max players 2–8, start, kick), live connected player indicators, and spectator promotion.
- [x] **P0 Real-Time Typing Race & 3D/2D Track**: Zero-lag `TypingBay`, `StartLights` clock sync (`time:ping` / `time:pong`), D1 text secrecy until GO, 200ms keystroke batching + 15s disconnect grace (`D13`), procedural 3D spline track (`Track3D` driven by `trackProfile`) + 2D single-frame multi-car pack & lane view (`Track`).
- [x] **P0 Server-Authoritative Scoring & Anti-Cheat**: Deterministic typing engine mirror (`engine.json` + Neha vector), `breakdown` metrics, `SPEED_CEILING`, `LOW_VARIANCE`, `PASTE`, `BLUR`, `IMPOSSIBLE_FIRST_KEY`, `SEQ_GAP`, `CLOCK_TAMPER`, and `COARSE_TIMER` handling.
- [x] **P1 Practice, Profiles, Leaderboards & Texts**: Practice track (`No ghost` / `My best` / `Top run`, `stopOnError` toggle, instant `Tab/Esc + Enter` restart), driver `Licence` profile with `TrendTrace` & QWERTY `KeyboardHeatmap`, IST Daily/Weekly/All-Time `Leaderboard` (10-race clean qualifier), and community text submission.
- [x] **P1 Stewards' Admin Console**: Live socket/room monitoring, p50/p95/p99 latency & event-loop metrics, text approval queue (`PENDING`/`ACTIVE`/`DISABLED`), `InquiryPanel` with `ReplayPlayer` (`CONFIRM`/`DISMISS`/ban), and user ban/role controls.
- [ ] **P2 Horizontal Multi-Node Redis RoomStore**: Out of scope in single-node build (`RoomStore` interface is ready for a future Redis adapter; see Known Limitations).

## Architecture
The React client in `frontend/` communicates with the Express + Socket.IO server in `backend/` over authenticated REST (`/api/v1`) and WebSocket channels. The server holds authoritative room state in memory (`RoomManager`), broadcasts 10 Hz deltas, grades finished runs by replaying keystroke batches through a pure deterministic typing/anti-cheat domain core, and persists races, results, leaderboards, and flags to MongoDB.

```text
+-----------------------+       REST /api/v1 (JSON + Cookie)        +---------------------------+
|   React 18 Frontend   | <---------------------------------------> |  Express + Socket.IO v4   |
|  (frontend/ Vite App) |       Socket.IO v4 (Realtime Arena)       |    (backend/ Node 20+)    |
+-----------------------+                                           +-------------+-------------+
                                                                                  |
                                                                     Mongoose v8  |
                                                                                  v
                                                                    +---------------------------+
                                                                    |     MongoDB Database      |
                                                                    | (Users, Texts, Races,     |
                                                                    |  Results, Keystrokes,     |
                                                                    |  Flags, PBs, KeyStats)    |
                                                                    +---------------------------+
```

## Local Setup
1. **Clone the repository**
   ```bash
   git clone <repo-url>
   cd new_frontend
   ```
2. **Backend setup & seed (`/backend`)**
   ```bash
   cd backend
   npm install
   cp .env.example .env   # Configure MONGO_URI, JWT secrets, CLIENT_URL=http://localhost:5173
   npm run seed           # Seeds 63 texts, 10 users, 155+ races, 2 OPEN flags
   npm run dev            # Runs HTTP + Socket.IO server on http://localhost:4000
   ```
3. **Frontend setup (`/frontend`)**
   ```bash
   cd ../frontend
   npm install
   cp .env.example .env   # VITE_API_URL=http://localhost:4000/api/v1, VITE_SOCKET_URL=http://localhost:4000
   npm run sync:vectors   # Copies shared domain vectors from ../backend/tests/vectors/
   npm run dev            # Starts Vite dev server on http://localhost:5173
   ```

## Test Credentials
- **Admin (Steward)**: `admin@demo.com` / `Admin@123` (`role: ADMIN`)
- **Racer**: `racer@demo.com` / `Racer@123` (`role: RACER`, `Neha_K`)
- **Other seeded racers** (password `Racer@123`): `aarav@demo.com`, `vikram@demo.com`, `meera@demo.com`, `kabir@demo.com`, `rohan@demo.com`, `zoya@demo.com`, `dev@demo.com`

## API Documentation
- OpenAPI 3.0 Spec: [`backend/docs/openapi.yaml`](backend/docs/openapi.yaml)
- REST Reference: [`backend/docs/API.md`](backend/docs/API.md)
- Socket.IO Events Contract: [`backend/docs/SOCKETS.md`](backend/docs/SOCKETS.md)
- Postman Collection: [`backend/docs/postman_collection.json`](backend/docs/postman_collection.json)

| Group | Key Endpoints (`/api/v1`) | Access |
| --- | --- | --- |
| **Auth** | `POST /auth/register`, `/auth/login`, `/auth/guest`, `/auth/refresh`, `/auth/logout`, `/auth/claim`, `GET /auth/me` | Public / Auth |
| **Users & Stats** | `GET /users/:username/stats`, `GET /users/:username/races`, `GET /users/me/weak-keys`, `GET /users/me/personal-bests`, `PATCH /users/me/settings` | Public / `RACER` |
| **Rooms & Races** | `POST /rooms`, `GET /rooms/:code`, `GET /races/:id`, `GET /races/:id/replay/:userId` | `RACER` / Owner / `ADMIN` |
| **Texts** | `GET /texts` (metadata only), `POST /texts`, `GET /texts/mine` | Public / `RACER` |
| **Leaderboard & Home** | `GET /leaderboard`, `GET /leaderboard/me`, `GET /home/summary` | Public / `RACER` |
| **Admin Stewards** | `GET/POST /admin/texts`, `PATCH /admin/texts/:id`, `GET /admin/flags`, `GET/PATCH /admin/flags/:id`, `GET/PATCH /admin/users/:id`, `GET /admin/rooms`, `GET /admin/metrics` | `ADMIN` |

## Known Limitations
1. **Single-node room store**: Active rooms live in-memory via `RoomStoreMemory` ([backend/src/realtime/roomStore.memory.js](backend/src/realtime/roomStore.memory.js)); scaling horizontally across multiple Node processes requires swapping in a Redis-backed `RoomStore` implementation.
2. **MongoDB transactions on standalone instances**: Standalone `mongod` without a replica set falls back automatically to ordered idempotent upserts keyed by `raceId` instead of multi-document transactions ([backend/docs/KNOWN_LIMITATIONS.md](backend/docs/KNOWN_LIMITATIONS.md)).
3. **Physical keyboard required for racing**: Mobile/touch devices without a physical keyboard show the `KeyboardRequired` notice on live race routes (`D20`), while read routes (leaderboard, profile, results) remain responsive down to 360px.

## Verification
```bash
# Backend lint + unit + integration tests
cd backend && npm run verify

# Frontend lint + unit/component/axe/perf tests + Vite build
cd frontend && npm run verify
```
