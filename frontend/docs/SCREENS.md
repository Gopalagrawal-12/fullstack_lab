# Screens & Routes (`SCREENS.md`)

- `/` — Starting Grid (Home) [F5/F7]: Single notched `QUICK RACE` CTA + `ModeDial`, inline `Join with code` (6-char, no `0/O/1/I`), `Create room`, `Practice`, `Today's board` `TimingTower` + `liveRacers` `SplitFlapNumber` (20 s visibility-gated poll), admin-disabled notice, guest sign-up prompt.
- `/auth` — Login / Register / Guest [F2]: Single typographic layout with `UnderlineTabs`, Zod validation matching backend rules (`3-16 chars`, `[A-Za-z0-9_ -]`), field-level `VALIDATION_ERROR` mapping, masked login failure copy, and automatic pending `claimToken` redemption.
- `/race/:code` — Live Arena (`WAITING`, `COUNTDOWN`, `RUNNING`, `FINISHED`) [F5/F6]: Morphs strictly from `room:state`, host settings/kick/invite copy, `StartLights` gantry, D1 sealed text release at GO, spectator `race:track` banner, 15 s reconnect grace bar, `server:shutdown` overlay, `room:kicked` exit.
- `/room/new` — Private Paddock Creation [F5]: `RequireRole(['RACER'])` + `BlockAdminRacing`, `ModeDial`, `2–8` stepper, `POST /rooms`.
- `/practice` — Solo Practice Track [F4]: `RequireRole(['RACER'])` + `BlockAdminRacing`, metadata filters (`ModeDial`, difficulty `UnderlineTabs`, search, pagination), ghost selector (`none`/`best`/`top`), `stopOnError` toggle, `practice:start` socket flow, `TypingBay`, breakdown summary + `VerifiedSeal`, and `Tab+Enter`/`Esc+Enter` instant restart.
- `/u/:username` — Driver Licence & Telemetry [F7]: `Licence` header (tier, barcode, KPI numerals), `TrendTrace` (WPM/Acc), mode breakdown bars, `KeyboardHeatmap` (own profile), personal bests (own), paginated recent laps table, inline settings drawer (`PATCH /users/me/settings`), banned/404/0-race states.
- `/result/:raceId` — Official Classification & Replay [F7]: `PhotoFinish`, `TimingTower`, `VerifiedSeal`, and `ReplayPlayer` (`GET /races/:id/replay/:userId`) for owner/admin.
- `/leaderboard` — Global Standings [F7]: Period `UnderlineTabs`, `ModeDial`, 25/page `TimingTower`, sticky `GET /leaderboard/me` bar for `RACER`, visible eligibility policy line.
- `/texts/submit` — Text Submission Scrutineering [F7]: `RequireRole(['RACER'])`, left form + right live cockpit preview, NFC + smart-quote/dash preview, 80–400 ASCII ruler gauge, `GET /texts/mine` status list.
- `/admin` — Stewards' Console [F8]: `RequireRole(['ADMIN'])`, 5 left-rail sections (`Live`, `Metrics` with 30-sample p95 sparkline ring buffer, `Texts` queue/CRUD, `Flags` + 3-column `InquiryPanel` with optimistic rollback, `Users` search/ban surfacing `SELF_BAN_FORBIDDEN` & `LAST_ADMIN_FORBIDDEN` verbatim).
- `/styleguide` — Hidden Design System Matrix [F1]
- `*` — Off Track (404) [F0]
