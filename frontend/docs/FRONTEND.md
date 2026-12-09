# Frontend Architecture (`FRONTEND.md`)

## Stack
- **React 18 + Vite** (ESM + JSDoc typedefs)
- **React Router v6** (route-level code splitting + per-route `ErrorBoundary`)
- **Zustand** (`authStore`, `roomStore`, `raceStore`, `settingsStore`, `toastStore`)
- **socket.io-client v4** (single connection after auth, 5s ack wrapper, Zod normalizers)
- **Tailwind CSS** (token & utility layer only; zero component library)
- **Framer Motion** (sparingly: FLIP rank shifts, stamp reveal, `MotionConfig` for reduced motion)
- **Three.js** (imperative 60fps 3D track & race car canvas)
- **Zod** (API/socket payload normalization + form validation)

## Data Flow (F0–F2)
`main.jsx` -> `Providers` (applies theme/font/calm CSS vars + silent `authStore.boot()` via `POST /auth/refresh`, showing `"Scrutineering..."` splash only if > 300ms) -> `RouterProvider` -> `Layout` -> route chunks.
Hot-path typing and 3D render state live outside React state in mutable refs/external stores so 200 WPM typing triggers minimal React commits.

## API & Auth Layer (`src/api/` & `src/stores/authStore.js`)
- `http(path, options)`: `credentials: 'include'`, attaches in-memory `Authorization: Bearer` header, unwraps `{ success, data }`, parses `{ error: { code, message, details } }` into `ApiError`.
- Single-flight refresh: concurrent `401 UNAUTHENTICATED` responses share one `POST /auth/refresh` promise, retry once, or clear session and redirect to `/auth` with `returnTo`.
- Guest sessions keep tokens in memory only; `claimTokens` are stored in memory + `sessionStorage` keyed by `raceId` and consumed once on `/auth`.

## Endpoint & Socket Consumption Map
| Backend Surface | Consumed In |
|---|---|
| `GET /home/summary` | `Home.jsx` |
| `POST /auth/{login,register,guest,refresh,logout,claim}` | `Auth.jsx`, `http.js`, `Layout.jsx` |
| `POST /rooms` | `RoomNew.jsx` |
| `GET /texts`, `GET /texts/mine`, `POST /texts` | `Practice.jsx`, `TextSubmit.jsx` |
| `GET /users/:username/{stats,races}`, `GET /users/me/{weak-keys,personal-bests}`, `PATCH /users/me/settings` | `Profile.jsx` |
| `GET /races/:id`, `GET /races/:id/replay/:userId` | `Result.jsx` |
| `GET /leaderboard`, `GET /leaderboard/me` | `Leaderboard.jsx` |
| `GET/POST/PATCH /admin/{rooms,metrics,texts,flags,users}` | `pages/Admin/index.jsx` |
| Socket events (`time:ping`, `room:*`, `host:*`, `practice:start`, `race:*`, `auth:*`, `server:shutdown`) | `realtime/socket.js`, `realtime/useRoomEvents.js`, `Practice.jsx`, `Race.jsx` |
