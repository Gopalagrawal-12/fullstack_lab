# TypeRace Frontend (`frontend/`)

React 18 + Vite client for **TypeRace**, built around **"The Pit Wall"** motorsport instrument design: a zero-lag typing cockpit (`TypingBay`), procedural 3D circuit (`Track3D`) with single-frame 2D car-logo telemetry (`Track`), synchronized `StartLights`, live `TimingTower`, `PhotoFinish`, QWERTY `KeyboardHeatmap`, and Stewards' `InquiryPanel`.

## Core Engineering Highlights
- **Zero-lag 150+ WPM Typing Cockpit**: Keystroke state lives outside React render trees in `useTyping` + ref-driven DOM class toggles (`TypingBay`), updating only the previous/current character spans and positioning a CSS-transform caret.
- **Deterministic Engine Mirror (`src/engine/`)**: Mirrors the backend reducer (`typingEngine.js`, `scoring.js`, `trackProfile.js`, `keyboardLayout.js`) for instant local feedback while keeping server `race:result` authoritative. Shared JSON vectors live in `tests/vectors/` via `npm run sync:vectors`.
- **Dual-Mode 3D & 2D Circuit (`Track3D` + `Track`)**:
  - **3D Track**: Custom Three.js spline geometry mapped from `trackProfile` (`STRAIGHT`, `KINK`, `CORNER`, `HAIRPIN`), typing-velocity acceleration, cornering slip, selectable chassis (`carModel`), circuits (`trackScene`), cameras (`chase`, `bumper`, `heli`), top pack strip, and live spline minimap.
  - **2D Fallback / Telemetry Mode**: Single-frame multi-car pack view + individual driver lanes rendered with custom SVG racing car logos, 60 fps `requestAnimationFrame` lerp, and `LIVE` / `LINK LOST` status bars.
- **Clock Sync & Reconnect Safety**: Median-filtered RTT offset estimation (`useClockSync`), `race:start` text sealing until `serverNow() >= startAt` (D1), 200 ms keystroke batching with monotonic sequence numbers, and automatic unacked batch resend within the 15 s disconnect window.
- **Accessibility & Themes**: Four WCAG AA themes (`night` Apex Gold, `papaya` Papaya GP, `paper` Paper Timing, `contrast` High Contrast), font scaling (`18–30px`), calm/reduced-motion support, Web Audio synthesizer (`sound.js`, off by default), and `axe-core` coverage.

## Tech Stack
- **UI & Routing**: React 18, Vite 6, React Router v6, Tailwind CSS v3, Framer Motion, `@fontsource/barlow-condensed`, `@fontsource/ibm-plex-mono`
- **State & Validation**: Zustand v5, Zod
- **Realtime & 3D**: `socket.io-client` v4, Three.js
- **Testing**: Vitest, `@testing-library/react`, Playwright, `axe-core`, ESLint, Prettier

## Routes Map (`src/app/router.jsx`)
| Route | Screen | Access |
| --- | --- | --- |
| `/` | Starting Grid (Quick Race by mode/difficulty, Join by code, Live racers, Today's top 5) | Public |
| `/auth` | Unified Login / Register / Guest Callsign screen | Public |
| `/race/:code` | Live Room (`WAITING` roster -> `COUNTDOWN` `StartLights` -> `RUNNING` `Track` + `TypingBay` -> `FINISHED` `PhotoFinish`) | Auth / Guest (Admins blocked) |
| `/room/new` | Private Room setup (Mode, Track Difficulty `ANY`/`EASY`/`MEDIUM`/`HARD`, 2–8 players) | `RACER` |
| `/practice` | Solo Practice (Filters, Ghost `No ghost` / `My best` / `Top run`, `stopOnError`, instant restart) | `RACER` |
| `/u/:username` | Driver Licence profile, KPIs, `TrendTrace`, `KeyboardHeatmap` (own), Personal Bests, Settings drawer | Public / Owner |
| `/result/:raceId` | Public race standings & owner/admin Replay | Public / Owner / `ADMIN` |
| `/leaderboard` | IST Daily / Weekly / All-Time standings + 10-race qualifier progress bar | Public / `RACER` |
| `/texts/submit` | Sector text submission with NFC/ASCII preview & submission history | `RACER` |
| `/admin` | Stewards' Console (Live rooms, p50/p95/p99 metrics, Text approvals, Flags `InquiryPanel`, Users) | `ADMIN` |

## Environment Variables (`.env`)
Copy `.env.example` to `.env`:

| Variable | Description | Example / Default |
| --- | --- | --- |
| `VITE_API_URL` | Backend REST base URL (includes `/api/v1`) | `http://localhost:4000/api/v1` |
| `VITE_SOCKET_URL` | Backend Socket.IO origin URL | `http://localhost:4000` |
| `VITE_ENABLE_DEBUG` | Enable hidden `Shift+D` Clock Sync Inspector inside rooms | `false` |

## Setup & NPM Scripts
```bash
cd frontend
cp .env.example .env
npm install
npm run sync:vectors   # Sync engine.json & trackProfile.json from ../backend/tests/vectors
npm run dev            # Vite dev server on http://localhost:5173
```

| Script | Purpose |
| --- | --- |
| `npm run dev` | Start Vite dev server (`localhost:5173`) |
| `npm run build` | Build production bundle into `dist/` |
| `npm run preview` | Preview built bundle locally |
| `npm run sync:vectors` | Sync shared backend test vectors into `tests/vectors/` |
| `npm run lint` / `npm run format` | Run ESLint / Prettier |
| `npm run test` / `npm run test:e2e` | Run Vitest unit/component/axe suite / Playwright E2E suite |
| `npm run verify` | Run ESLint + Vitest + production Vite build |

## Deployment Notes
- Set `VITE_API_URL` (`https://<backend-host>/api/v1`) and `VITE_SOCKET_URL` (`https://<backend-host>`) before building (Vite embeds env vars at build time).
- [`vercel.json`](vercel.json) rewrites all routes to `/index.html` for clean SPA deep links.

## Documentation Index (`docs/`)
- [`docs/FRONTEND.md`](docs/FRONTEND.md) — Architecture, stores, and endpoint/socket map
- [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md) — Tokens, typography, motion rules, and signature components
- [`docs/SCREENS.md`](docs/SCREENS.md) · [`docs/REALTIME_CLIENT.md`](docs/REALTIME_CLIENT.md) — Route behaviors, clock sync, and batching
- [`docs/ACCESSIBILITY.md`](docs/ACCESSIBILITY.md) · [`docs/TESTING.md`](docs/TESTING.md) · [`docs/FEATURE_CHECKLIST.md`](docs/FEATURE_CHECKLIST.md) · [`docs/VIVA_NOTES.md`](docs/VIVA_NOTES.md)
