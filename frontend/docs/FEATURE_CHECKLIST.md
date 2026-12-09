# Feature & Verification Checklist

Maps every specification requirement ID and Backend Addendum item to the implementing client files and verification tests.

| ID | Requirement | Implementing Files | Verification |
|---|---|---|---|
| **AUTH-1** | Login, Register, Guest (3-16 `[A-Za-z0-9_ -]`), single-flight refresh, in-memory token, guest claim | `src/api/{http,errors}.js`, `src/api/endpoints/auth.js`, `src/stores/authStore.js`, `src/pages/Auth.jsx`, `src/app/guards.jsx` | `tests/unit/authAndApi.test.jsx` (4 tests) |
| **ROOM-1** | Quick Race matchmaking, inline 6-char Join-with-code, 10s drain bar | `src/pages/Home.jsx`, `src/pages/Race.jsx`, `src/stores/roomStore.js`, `src/realtime/useRoomEvents.js` | `tests/unit/realtimeAndRooms.test.jsx` |
| **ROOM-2** | Private rooms (`POST /rooms`, 2-8 players), host mode/capacity/start/kick, invite copy | `src/pages/RoomNew.jsx`, `src/pages/Race.jsx`, `src/components/TimingTower.jsx` | `tests/unit/realtimeAndRooms.test.jsx` |
| **RACE-1** | 5-light gantry countdown driven by `startAt` vs `serverNow()` (`useClockSync`) | `src/components/StartLights.jsx`, `src/hooks/useClockSync.js`, `src/components/ClockDebugOverlay.jsx` | `tests/unit/clockAndBatcher.test.js`, `tests/unit/realtimeAndRooms.test.jsx` |
| **RACE-2** | D1 text protection: `race:start` held in memory vault, absent before GO | `src/stores/raceStore.js` (`sealedRaceStart`), `src/realtime/useRoomEvents.js` | `tests/unit/realtimeAndRooms.test.jsx`, `tests/e2e/typerace.spec.js` |
| **RACE-3** | Zero-lag `TypingBay` (3 lines, transform caret, D4 `stopOnError`, 200ms/60-key batcher) | `src/components/TypingBay.jsx`, `src/hooks/useTyping.js`, `src/engine/{typingEngine,batcher}.js` | `tests/unit/typingBay.test.jsx` (incl. 1,200-keystroke Profiler test), `tests/unit/engine.test.js` |
| **RACE-4** | Live 3D track (`Track3D` from `trackProfile`, typing acceleration/braking/slip) + 2D fallback | `src/engine/{trackGeometry3D,carLivery}.js`, `src/components/{Track3D,Track}.jsx` | `tests/unit/trackAndPhotoFinish.test.jsx` |
| **RACE-5** | Results (`PhotoFinish`, `VerifiedSeal`, 8s next-race bar, guest `claimToken`) | `src/components/{PhotoFinish,VerifiedSeal}.jsx`, `src/pages/{Race,Result}.jsx` | `tests/unit/trackAndPhotoFinish.test.jsx` |
| **CHEAT-2** | Paste/IME blocks, `race:signal`, Stewards `InquiryPanel` + `ReplayPlayer` + optimistic rollback | `src/hooks/useTyping.js`, `src/components/{InquiryPanel,ReplayPlayer}.jsx`, `src/pages/Admin/index.jsx` | `tests/unit/typingBay.test.jsx`, `tests/unit/admin.test.jsx` |
| **TXT-1** | Text submission with NFC/ASCII preview, 80-400 gauge, `GET /texts/mine`, Admin queue | `src/pages/TextSubmit.jsx`, `src/pages/Admin/index.jsx` | `tests/unit/readScreens.test.jsx` |
| **STAT-1** | Profile `Licence` tier, KPIs, `TrendTrace`, mode breakdown, recent races, settings drawer | `src/components/{Licence,TrendTrace}.jsx`, `src/pages/Profile.jsx` | `tests/unit/readScreens.test.jsx` |
| **STAT-2** | Own `KeyboardHeatmap` with min-press threshold & keyboard-focusable keys | `src/components/KeyboardHeatmap.jsx`, `src/engine/keyboardLayout.js` | `tests/unit/readScreens.test.jsx` |
| **LB-1** | Global `Leaderboard` (daily/weekly/all-time, sticky `/me`, rule policy) + Home `Today's board` | `src/pages/{Leaderboard,Home}.jsx`, `src/components/TimingTower.jsx` | `tests/unit/readScreens.test.jsx`, `tests/unit/realtimeAndRooms.test.jsx` |
| **GHOST-1** | Ghost cars in 3D/2D `Track` + Practice ghost selector (`none`/`best`/`top`) | `src/components/{Track,Track3D}.jsx`, `src/pages/Practice.jsx` | `tests/unit/trackAndPhotoFinish.test.jsx` |
| **PRAC-1** | Solo Practice (`GET /texts`, `practice:start`, `Tab+Enter`/`Esc+Enter` instant restart) | `src/pages/Practice.jsx`, `src/components/TypingBay.jsx` | `tests/unit/typingBay.test.jsx` |
| **THEME-1** | 3 WCAG AA themes (`night`, `paper`, `contrast`), font size S-XL, Calm Mode, axe audit | `src/styles/{tokens,themes,typography,base}.css`, `src/stores/settingsStore.js`, `src/pages/Styleguide.jsx` | `tests/unit/polishAudit.test.jsx`, `tests/unit/designSystem.test.jsx` |
| **A1–A4** | `trackProfile` builder, `race:track` spectator metadata, Neha/A3 `breakdown` telemetry | `src/engine/{trackProfile,scoring,typingEngine}.js`, `src/realtime/normalizers.js` | `tests/unit/engine.test.js` |
