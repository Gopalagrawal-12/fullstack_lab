# Backend Architecture (`ARCHITECTURE.md`)

## Layering Invariant
`routes -> controllers -> services -> repositories -> models`
- **Controllers**: parse/validate HTTP payloads (Zod), call one service, shape `{ success, data }` response.
- **Services**: enforce business rules with zero Express `req`/`res` coupling.
- **Repositories**: encapsulate all Mongoose queries and atomic persistence (`persistenceTx.js`).
- **Domain (`src/domain/`)**: 100% pure functions (`zero I/O`, `zero Date.now()`, `zero Math.random()`). Time and seeded randomness are injected explicitly.
- **Realtime (`src/realtime/`)**: thin Zod-validated socket handlers delegating to `roomManager`, `raceRunner`, and `roomStore.memory.js`.
- **Composition Root (`src/container.js`)**: wires all repositories, services, and realtime managers via factory functions.

## Concurrency & State Invariants
1. **Single-Threaded Atomic Matchmaking (Rule 12)**: Seat checks (`participants.length >= maxPlayers`), host privilege verification, and room state transitions (`WAITING -> COUNTDOWN -> RUNNING -> FINISHED -> WAITING`) execute synchronously with **zero `await`** between the capacity/status read and mutation.
2. **In-Memory vs MongoDB Split**: Ephemeral active room rosters, keystroke batch reordering queues (`pendingBatches`), 10 Hz `ProgressTicker` loops, and cached `trackProfile` live in `RoomStore` for zero-DB-latency progress updates. Completed races, normalized results, compact keystroke logs, personal bests, key stats, and flags persist to MongoDB only on `finishRace` (`persistenceTx.js`).
3. **Timer Ownership**: Every room timer (`waitTimer`, `countdownTimer`, `leadTimer`, `progressInterval`, `endAfterFirstTimer`, `hardCapTimer`, `resultsTimer`, and per-racer `disconnectTimer`) registers on the room object and clears in `clearRoomTimers(room)` on race finish, room destruction, or graceful shutdown (`server:shutdown`).

## Race Lifecycle Sequence
```
1. WAITING   ── room:quick / room:join / host:start / PUBLIC_WAIT_MS elapsed
2. COUNTDOWN ── emit race:countdown { raceId, startAt }; at startAt - TEXT_LEAD_MS (250ms):
                  ├─ Racers     <- race:start { raceId, text, startAt, trackProfile }
                  └─ Spectators <- race:track { raceId, trackProfile, startAt } (no text!)
3. RUNNING   ── race:keys (200ms batches, D3 bounds) -> typingEngine.applyKeyMut
                  ProgressTicker (10 Hz) -> race:progress (changed racers + ghost)
4. FINISHED  ── wait FINAL_SEQ_WAIT_MS (2s) -> replay() + scoreEngineResult() + analyse()
                  persistFinishedRace() -> race:result (private) & race:final (public)
5. RESET     ── after RESULTS_WINDOW_MS (8s) -> WAITING + promote spectators
```
