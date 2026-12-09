# TypeRace Backend (`backend/`)

Production-grade Node.js 20+ / Express / Socket.IO v4 / MongoDB backend for **TypeRace**, where the server acts as the authoritative typing engine, anti-cheat judge, scoreboard compiler, and 3D `trackProfile` generator.

## Quick Start
```bash
cd backend
cp .env.example .env
npm install
npm run seed          # Populate 63 texts, 10 users, 155+ races, 2 OPEN flags
npm run dev           # Starts HTTP + Socket.IO on http://localhost:4000
```

## Demo Credentials (created by `npm run seed`)
| Role | Email | Password |
| --- | --- | --- |
| `ADMIN` | `admin@demo.com` | `Admin@123` |
| `RACER` | `racer@demo.com` | `Racer@123` |
| Additional seeded racers | `neha@demo.com`, `arjun@demo.com`, ... | `Racer@123` |

## Verification, Load Test & Cheat Demo
```bash
npm run verify        # ESLint + full Vitest unit & integration suite
npm run test:coverage # Coverage report across src/domain/** & src/services/**
npm run loadtest      # 50 racers across 7 rooms + 2 spectators against running server
npm run cheatbot      # Registers 400 WPM bot, proves SPEED_CEILING + LOW_VARIANCE & board exclusion
```

## Architecture & Documentation
- `docs/SPEC.md` — Locked decisions `D1–D22`
- `docs/ARCHITECTURE.md` — Layering, concurrency invariants, race sequence
- `docs/API.md` & `docs/openapi.yaml` & `docs/postman_collection.json` — REST reference & exports
- `docs/SOCKETS.md` — Socket.IO v4 events, rate limits, worked timeline
- `docs/SCORING.md` · `docs/TRACKPROFILE.md` · `docs/ANTICHEAT.md` — Domain math & weights
- `docs/TESTING.md` · `docs/FEATURE_CHECKLIST.md` · `docs/VIVA_NOTES.md` · `docs/DECISIONS.md`
