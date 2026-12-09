# Viva Notes (`VIVA_NOTES.md`)

## F0 — App Shell, Tokens & Glyphs
- **What**: Vite + React 18 scaffold, Tailwind CSS variable layer, self-hosted `@fontsource` fonts, `settingsStore`, `toastStore`, `ErrorBoundary`, `Layout`, `OffTrack`, custom 1.5px SVG glyphs.
- **Why**: Self-hosting fonts prevents layout shift and guarantees offline/exam reliability; CSS variables allow instant theme switching without re-rendering React trees; custom glyphs avoid third-party icon bloat and maintain a cohesive 1.5px technical line weight.
- **Likely Examiner Questions**:
  1. *Why put `border-radius: 0px` globally and use `clip-path` for notches?* To enforce the Pit Wall instrument aesthetic consistently and prevent rounded card regressions without extra wrapper DOM elements.
  2. *Why use `ErrorBoundary` per route?* So a rendering fault in one lazy-loaded sector (e.g., 3D WebGL or replay) does not crash navigation or lose session state across the app.
  3. *Why self-host `@fontsource/ibm-plex-mono` with ligatures disabled?* Ligatures turn `!=` or `=>` into combined glyphs, which confuses typists in `CODE` mode about which physical character comes next.

## F1 — Pit Wall Design System
- **What**: `PitButton`, `PitInput`, `ModeDial`, `UnderlineTabs`, `RadioToastStack`, `RulerSkeleton`, `EmptyState`, `ErrorState`, `SplitFlapNumber`, `useReducedMotion`, and `/styleguide`.
- **Why**: Reusable primitives enforce consistent keyboard semantics (roving tabindex in `ModeDial`), accessibility (`aria-live`, `aria-invalid`), and zero-rounded-card aesthetics across every route.
- **Likely Examiner Questions**:
  1. *How does `ModeDial` keyboard navigation work?* Using WAI-ARIA `radiogroup`/`radio` roving `tabIndex` (0 on active, -1 on others) and arrow/Home/End key handlers that update selection and move DOM focus.
  2. *Why avoid CSS `width`/`height` animations in `RulerSkeleton` and `SplitFlapNumber`?* Animating `transform` stays on the GPU compositor thread and avoids layout reflows.
  3. *How is Calm Mode enforced globally?* Setting `data-calm="true"` on `:root` collapses CSS transitions/animations and sets Framer Motion's `<MotionConfig reducedMotion="always">`.

## F2 — API Layer & Authentication
- **What**: `http.js`, `errors.js`, `endpoints/*.js`, `authStore.js`, `guards.jsx`, and `/auth`.
- **Why**: Keeping access tokens strictly in memory avoids XSS `localStorage` exfiltration while the `httpOnly` refresh cookie restores sessions silently; a single-flight `refreshInFlight` promise prevents multiple simultaneous 401 calls from triggering race-condition token rotations.
- **Likely Examiner Questions**:
  1. *What happens if three parallel API calls fail with 401 at the exact same moment?* They all await the same `refreshInFlight` promise, so `POST /auth/refresh` runs exactly once and all three retry with the new token.
  2. *Why mask login errors instead of displaying "Wrong password"?* Account enumeration protection — revealing whether an email exists leaks user records.
  3. *How are guest results saved after registering?* The server returns a `claimToken` on race finish, stored in `sessionStorage` keyed by `raceId`, and `Auth.jsx` submits `POST /auth/claim` once immediately after login/registration.

## F3 — Engine Mirror, TrackProfile, Clock Sync & Batcher
- **What**: `typingEngine.js`, `scoring.js`, `trackProfile.js`, `keyboardLayout.js`, `replay.js`, `batcher.js`, and `useClockSync.js`.
- **Why**: The client needs an exact local mirror of the server typing engine for zero-latency visual feedback and replay playback, while server `race:result` remains authoritative. `trackProfile` turns text lexical difficulty into deterministic 3D track curves (`STRAIGHT`, `KINK`, `CORNER`, `HAIRPIN`).
- **Likely Examiner Questions**:
  1. *Why compute `offset = serverNow - (t0 + rtt/2)` and take the median after discarding `rtt > 2x median`?* Asymmetric network spikes skew `rtt/2`; dropping high-RTT outliers and taking the median prevents a single congested packet from shifting the race start lights.
  2. *Why keep an unacked batch ring buffer instead of fire-and-forget?* If the WebSocket drops for up to 15 s (D13), unacknowledged keystroke batches are replayed in order upon rejoin without duplicating already-accepted `seq` numbers.
  3. *Why never send WPM or progress from the client?* Anti-cheat integrity: the server derives progress, WPM, and verification exclusively from timestamped keystroke streams.

## F4 — TypingBay, Socket Core & Solo Practice
- **What**: `TypingBay.jsx`, `useTyping.js`, `VerifiedSeal.jsx`, `realtime/{events,normalizers,socket}.js`, and `Practice.jsx`.
- **Why**: Updating 400 React character nodes per keystroke causes frame drops at 150–200 WPM. `TypingBay` isolates character spans inside a `React.memo` tree and updates only changed indices + the transform-moved caret imperatively while React only receives 100 ms HUD snapshots.
- **Likely Examiner Questions**:
  1. *How do you prove TypingBay has zero per-keystroke React re-renders?* The `typingBay.test.jsx` Profiler test fires ~1,200 keystrokes on a 400-char text and asserts `typingCommits <= 2`.
  2. *Why block `compositionstart` and send `race:signal` only once for paste?* IME composition violates D20 direct-keystroke rules, and sending `paste` once avoids flooding the socket while alerting the typist before flagging.
  3. *How does instant restart work without touching the mouse?* Pressing `Tab` or `Esc` arms a 1.5 s window so pressing `Enter` immediately re-emits `practice:start` with the same text and settings.

## F5 — Realtime Socket, StartLights, TimingTower & Room Screens
- **What**: `roomStore.js`, `raceStore.js` (with `liveProgressMap` & D1 `sealedRaceStart`), `useRoomEvents.js`, `StartLights.jsx`, `TimingTower.jsx`, `ClockDebugOverlay.jsx`, `Home.jsx`, `RoomNew.jsx`, `Race.jsx`, `KeyboardRequired.jsx`.
- **Why**: Keeping `race:start` text in a non-rendered module vault until `serverNow() >= startAt` guarantees no player can inspect the DOM, Zustand state, or storage to read the prompt early during countdown. Driving `StartLights` via `requestAnimationFrame` against `startAt` prevents background-tab `setInterval` drift.
- **Likely Examiner Questions**:
  1. *What happens if a user's system clock is 5 minutes wrong?* `useClockSync` measures server offset on connect and compares `serverNow()` against `startAt`, so both racers see GO within milliseconds of each other.
  2. *Why store `liveProgressMap` outside Zustand?* 10 Hz updates for 8 cars would trigger 80+ state selector evaluations/sec; a plain `Map` read by the `rAF` loop keeps React idle.
  3. *How do spectators join mid-race safely?* They receive `race:track` (`trackProfile` + `startAt`) without `text` and see a `"Spectating — you're next on grid"` banner.

## F6 — 3D Track Space, Car Kinematics, PhotoFinish & Web Audio
- **What**: `trackGeometry3D.js`, `carLivery.js`, `Track3D.jsx`, `Track.jsx`, `PhotoFinish.jsx`, `sound.js`.
- **Why**: Direct imperative Three.js renders 8 open-wheel cars on a procedural `CatmullRomCurve3` built from `trackProfile` segments at 60 fps without touching React reconciliation; `computeCarKinematics` couples typing velocity to car acceleration, idle coasting, and error slip while clamping spline progress `s` monotonically.
- **Likely Examiner Questions**:
  1. *How does difficult vocabulary create turns on the 3D track?* `buildTrackProfile` scores per-word difficulty (off-home-row, pinky, shift/symbols, same-finger bigrams) and emits `KINK`/`CORNER`/`HAIRPIN` segments with `dir: L|R`, which `buildTrackSpline` turns into 3D curves and apex curbs while `STRAIGHT` stays flat.
  2. *Can typing fast in 3D let a car overtake unfairly ahead of server text?* No — spline position `s` is clamped to `pos / totalChars` (lerped forward, never backwards), while typing cadence drives instantaneous speed (`km/h`), throttle, tail-light braking, and camera surge.
  3. *How do you handle browsers without WebGL or users preferring reduced motion?* `Track.jsx` checks `useReducedMotion()` and WebGL availability, seamlessly rendering the 2D `translate3d` tick-ruler lane view.

## F7 — Profile, Result, Leaderboard & TextSubmit
- **What**: `Licence.jsx`, `TrendTrace.jsx`, `KeyboardHeatmap.jsx`, `ReplayPlayer.jsx`, `Profile.jsx`, `Result.jsx`, `Leaderboard.jsx`, `TextSubmit.jsx`.
- **Why**: Custom SVG charts and keyboards avoid third-party chart theme bloat while giving full keyboard focusability and exact Pit Wall hairlines; `ReplayPlayer` reuses the pure `engine/replay.js` evaluator so replay output always matches live typing rules.
- **Likely Examiner Questions**:
  1. *Why mark keys under `minKeyThreshold` hollow in `KeyboardHeatmap`?* Low sample counts (e.g. 1 error in 2 presses = 50%) create misleading error heat; hollow dashed keys communicate insufficient sample size honestly.
  2. *Why show an inter-key interval comb trace in `ReplayPlayer`?* Human typists have natural variance (`intervalStdMs > 0`), whereas scripted bots appear as uniform flat comb teeth.
  3. *How does `TextSubmit` avoid unexpected character rejections?* `normalizeTextPreview` mirrors server NFC + smart-quote/em-dash conversion in real time so the user sees the exact ASCII text being submitted.

## F8 — Stewards' Console & InquiryPanel
- **What**: `InquiryPanel.jsx` and `pages/Admin/index.jsx` (`Live`, `Metrics`, `Texts`, `Flags`, `Users`).
- **Why**: Stewards need fast triage: `InquiryPanel` unites signal-weight bars, `ReplayPlayer`'s flat-comb cadence detector, and optimistic confirm/dismiss with rollback on failure so decisions feel instantaneous yet never drift from server state.
- **Likely Examiner Questions**:
  1. *How is optimistic UI rolled back if `PATCH /admin/flags/:id` fails?* Prior `items` and `selectedFlag` snapshots are captured before mutating state and restored inside the `catch` block alongside a Race Control error toast.
  2. *How do you render the latency sparkline without an external chart library?* A 30-sample ring buffer (`p95RingRef`) updated every 5 s renders a pure SVG `<path>` normalized to max latency.
  3. *Why enforce both route guards (`RequireRole(['ADMIN'])`) and backend error surfacing?* Route guards prevent accidental navigation, while backend 403/policy checks (`SELF_BAN_FORBIDDEN`, `LAST_ADMIN_FORBIDDEN`) remain the security authority.
