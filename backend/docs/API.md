# TypeRace REST API Reference (`API.md`)

Base URL: `/api/v1` (plus `/api/v1/health` and `/api/v1/ready`).  
Machine-readable spec: [`openapi.yaml`](./openapi.yaml) and [`postman_collection.json`](./postman_collection.json).

## Response Envelopes
- **Success**: `{ "success": true, "data": <payload>, "message"?: "<text>" }`
- **List Pagination**: `{ "items": [...], "page": 1, "limit": 25, "total": 100, "totalPages": 4 }` (`limit` capped at `100`)
- **Error**: `{ "success": false, "error": { "code": "<ERROR_CODE>", "message": "<human text>", "details"?: [...] } }`

Standard error codes (`src/utils/errorCodes.js`):
`VALIDATION_ERROR` (400), `UNAUTHENTICATED` (401), `FORBIDDEN` (403), `GUEST_NOT_ALLOWED` (403), `BANNED` (403), `NOT_FOUND` (404), `ROOM_NOT_FOUND` (404), `CONFLICT` (409), `ROOM_FULL` (409), `RACE_IN_PROGRESS` (409), `TEXT_INVALID` (400), `RATE_LIMITED` (429), `SELF_BAN_FORBIDDEN` (400), `LAST_ADMIN_FORBIDDEN` (400).

## Endpoints

### Auth (`/api/v1/auth`)
| Method & Path | Auth / Role | Purpose |
| --- | --- | --- |
| `POST /auth/register` | Public (strict rate limit) | Create `RACER` account, set `httpOnly` refresh cookie, return `{ user, accessToken }`. |
| `POST /auth/login` | Public (IP + account limit) | Log in; identical `INVALID_CREDENTIALS` error whether email or password fails. |
| `POST /auth/guest` | Public | Issue 2h `GUEST` token after nickname regex (`3–16` chars `[A-Za-z0-9_ -]`) & profanity checks. |
| `POST /auth/refresh` | Refresh cookie | Rotate opaque refresh token; token reuse revokes the entire token family (`D16`). |
| `POST /auth/logout` | Cookie | Revoke current refresh token family and clear cookie. |
| `GET /auth/me` | Bearer | Return caller profile (`RACER`/`ADMIN`) or guest metadata (`GUEST`). |
| `POST /auth/claim` | `RACER` | Attach a single-use guest `claimToken` (within 24h) to the signed-in account (`D14`). |

### Users & Profile (`/api/v1/users`)
| Method & Path | Auth / Role | Purpose |
| --- | --- | --- |
| `GET /users/:username/stats` | Public | Career KPIs, WPM/accuracy trend series, and mode breakdown; minimal response if banned. |
| `GET /users/:username/races` | Public | Paginated race history (`page`, `limit`). |
| `GET /users/me/weak-keys` | `RACER` | Per-physical-key error stats (`MIN_WEAK_KEY_PRESSES = 15`). |
| `PATCH /users/me/settings` | `RACER` / `ADMIN` | Persist `theme`, `sound`, `fontSize`, `trackView`, `cameraMotion`, `paceNotes`, `calmMode`. |
| `GET /users/me/personal-bests` | `RACER` | Unflagged personal bests keyed by text. |

### Rooms, Texts, Races, Leaderboard & Home
| Method & Path | Auth / Role | Purpose |
| --- | --- | --- |
| `POST /rooms` | `RACER` | Create private room (`mode`, `maxPlayers` 2–8); returns `{ code, inviteUrlPath }`. |
| `GET /rooms/:code` | Any Auth | Return room metadata only (never race text, `D1`). |
| `GET /texts` | Public | Paginated `ACTIVE` text metadata (`id`, `mode`, `difficulty`, `length`, `source`, never `body`). |
| `POST /texts` | `RACER` | Submit NFC/ASCII text (`80–400` chars) -> creates `PENDING` record; deduped by `bodyHash`. |
| `GET /texts/mine` | `RACER` | List caller's submitted texts and moderation status. |
| `GET /races/:id` | Optional Bearer | Public podium table; `reasons` and `breakdown` returned ONLY for owner or `ADMIN` (`D22`). |
| `GET /races/:id/replay/:userId` | Owner or `ADMIN` | Completed race keystrokes, text `body`, `trackProfile`, and final `result` summary. |
| `GET /leaderboard` | Public | `?period=daily|weekly|alltime&mode=QUOTES|CODE|HINGLISH|NUMBERS&page&limit` (`D9`, `D10`). |
| `GET /leaderboard/me` | `RACER` | Caller's rank (`>= 10` clean races in mode) plus neighbouring entries. |
| `GET /home/summary` | Public | `liveRacers` count and `todayTop5` for the requested `mode`. |

### Admin Moderation (`/api/v1/admin` — `ADMIN` only)
| Method & Path | Purpose |
| --- | --- |
| `GET /admin/rooms` | Snapshot of all active in-memory rooms and participant counts. |
| `GET /admin/metrics` | Sockets, rooms by status, batch->progress p50/p95/p99 latency, event-loop delay, memory, uptime. |
| `GET /admin/texts` / `POST /admin/texts` / `PATCH /admin/texts/:id` | List, create (`ACTIVE`), approve, disable, or edit texts. |
| `GET /admin/flags` / `GET /admin/flags/:id` / `PATCH /admin/flags/:id` | List flags (`OPEN`/`CONFIRMED`/`DISMISSED`), inspect full replay + `trackProfile` + `breakdown`, resolve (`CONFIRM`/`DISMISS`, optional `ban`, `note`). |
| `GET /admin/users` / `PATCH /admin/users/:id` | Search/paginate users, toggle `isBanned` (enforces `SELF_BAN_FORBIDDEN` & `LAST_ADMIN_FORBIDDEN`, kicks live sockets). |
