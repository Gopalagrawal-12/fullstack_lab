# Testing Strategy (`TESTING.md`)

- **Unit & Component (Vitest + Testing Library + jsdom)**: `npm run test`
- **Accessibility**: `axe-core` audit helper on mounted routes/components
- **Performance**: 400-char 200 WPM typing commit & latency test
- **E2E (Playwright)**: Specs in `tests/e2e/` targeting real backend + seed (`npm run test:e2e`)
- **Full local verify gate**: `npm run verify` (`eslint` + `vitest` + `vite build`)

## Test Coverage Summary (41 Vitest Tests across 11 Files)
- `smoke.test.jsx`: 404 `OffTrack`, licence tier math, error/reason dictionaries.
- `designSystem.test.jsx`: `ModeDial` keyboard navigation, `RadioToastStack` max-3 live region, `EmptyState`/`ErrorState`/`RulerSkeleton`/`SplitFlapNumber`, `/styleguide` axe check.
- `authAndApi.test.jsx`: Concurrent 401 single-flight refresh, refresh-failure logout, Zod schemas, `VALIDATION_ERROR` field mapping, masked login errors.
- `engine.test.js`: Neha vector (`230/9/239`, `67.98` gross, `68` net, `96.2%`, `40.6s`), D4 `stopOnError`, CODE-mode uncorrected errors, `trackProfile` determinism & `<5ms` runtime, `replay`, `reasons` coverage.
- `clockAndBatcher.test.js`: 60-key batch splitting, monotonic `seq`, unacked resend on reconnect, 10 batches/s burst cap, 5-minute wrong-clock offset & RTT outlier rejection.
- `typingBay.test.jsx`: Imperative class updates, `stopOnError`, paste & IME blocking, 1,200-keystroke 400-char Profiler test (`<= 2` React commits).
- `realtimeAndRooms.test.jsx`: `StartLights` rAF countdown & GO, `TimingTower` ordering/kick, D1 sealed-text storage/memory isolation, `Home` room-code validation & admin policy.
- `trackAndPhotoFinish.test.jsx`: 3D spline generation, forward-only car kinematics, idle deceleration, error slip, 2D lane fallback, `PhotoFinish` trace & `NEW BEST` stamp.
- `readScreens.test.jsx`: `Licence`, `TrendTrace` (0/1/N points), `KeyboardHeatmap`, `ReplayPlayer`, `Profile` empty state, `Leaderboard` sticky `/me`, `TextSubmit` NFC/ASCII validation.
- `admin.test.jsx`: `RequireRole` non-admin block, `InquiryPanel` score weights + optimistic rollback, `SELF_BAN_FORBIDDEN` verbatim surfacing.
- `polishAudit.test.jsx`: WCAG AA (`>= 4.5:1`) contrast verification for all 3 themes + `axe-core` audit across 9 routes.
- `tests/e2e/typerace.spec.js`: Playwright E2E spec for multi-context live races, D1 storage absence, and 360px overflow check against a running seeded backend.
