# Realtime Client (`REALTIME_CLIENT.md`)

## Clock Synchronization (`hooks/useClockSync.js`)
1. On socket connect (and every 60 s thereafter), send 5 `time:ping` samples spaced 120 ms apart with `t0 = Date.now()` and local high-res stopwatch `performance.now()`.
2. Compute `rtt = performance.now() - basePerf` and `offset = serverNow - (t0 + rtt / 2)`.
3. Discard samples with `rtt > 2 * medianRtt` (floor 10 ms), then take the median `offset`.
4. Expose `serverNow() = Date.now() + offset` and `{ offset, rtt, drift, ready }`.

## Keystroke Batching (`engine/batcher.js`)
- Buffers `{ k, t }` where `t = event.timeStamp - localStartPerf`.
- Flushes every `200 ms` (and immediately with `final: true` on completion), splitting payloads at `60` keys max and honoring the `10 batches/s` cap.
- Maintains monotonic `seq` starting at `0` and an `unacked` ring buffer; on reconnect, acknowledges up to server `lastAcceptedSeq` and resends remaining batches.

## Typing Engine Mirror (`engine/typingEngine.js`, `engine/scoring.js`, `engine/trackProfile.js`)
- Mirrors D4 `stopOnError` semantics, Neha vector counters (`correctKeystrokes`, `errorKeystrokes`, `totalKeystrokes`, `backspaces`, `uncorrectedErrors`, `grossWpm`, `netWpm`, `accuracy`, `perSecond`, `keyStats`), and Addendum A1 `buildTrackProfile(text, mode)`.

## Event Handling & D1 Security (`realtime/useRoomEvents.js`, `stores/raceStore.js`)
| Event | Direction | Action |
|---|---|---|
| `time:ping` / `time:pong` | C->S / S->C | 5-probe RTT outlier-filtered clock sync |
| `room:quick`, `room:join`, `room:leave` | C->S | 5 s ack wrapper (`emitWithAck`) |
| `host:settings`, `host:start`, `host:kick` | C->S | Private paddock host actions |
| `room:state` | S->C | Authoritative room status (`WAITING`/`COUNTDOWN`/`RUNNING`/`FINISHED`) + `liveProgressMap` sync |
| `race:countdown` | S->C | Sets `startAt`; `StartLights` drives 5-4-3-2-1 gantry via `requestAnimationFrame` |
| `race:start` | S->C | Text sealed in module-scoped `sealedRaceStart` ref (~250ms before GO), released into `TypingBay` ONLY when `serverNow() >= startAt` |
| `race:track` | S->C | Spectator-only `trackProfile` + `startAt` (never contains `text`) |
| `race:progress` | S->C | Updates mutable `liveProgressMap` (never backwards) outside React state |
| `race:result`, `race:final` | S->C | Official scores, `breakdown`, `claimToken` (guests), podium results |
| `room:kicked`, `room:error`, `server:shutdown` | S->C | Kick notice, toast error copy, shutdown overlay |
| `auth:expiring` / `auth:renew` | S->C / C->S | Single-flight refresh without dropping socket |

```mermaid
sequenceDiagram
  participant S as Server
  participant V as SealedVault (D1)
  participant L as StartLights (rAF)
  participant T as TypingBay
  S->>V: race:start (~250ms before GO)
  S->>L: race:countdown { startAt }
  Note over V,T: Text absent from DOM/Zustand/Storage
  L->>V: serverNow() >= startAt (GO!)
  V->>T: Release text & focus input
```
