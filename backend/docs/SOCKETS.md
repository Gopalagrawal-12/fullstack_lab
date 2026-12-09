# Socket.IO Realtime Protocol (`SOCKETS.md`)

Handshake connects with `{ auth: { token } }` using either a `RACER`, `ADMIN`, or `GUEST` JWT. Banned users are rejected at handshake (`BANNED`). A second connection for the same `userId` cleanly takes over the session (`D13`).

## Client -> Server Events (All Ack `{ ok, data | error }`)
| Event | Payload (Zod-validated) | Authorization | Behavior |
| --- | --- | --- | --- |
| `time:ping` | `{ t0: number }` | Any | Immediate `{ t0, serverNow }` reply with zero DB I/O. |
| `room:quick` | `{ mode }` | `RACER`, `GUEST` | Matchmakes into open `PUBLIC` room for `mode` (or creates one). Starts 10s timer on 2nd racer or ghosts solo racer after 10s (`D11`). |
| `room:join` | `{ code }` | `RACER`, `GUEST` | Joins private/public room; joins `COUNTDOWN`/`RUNNING` as spectator; rejoins disconnected slot within 15s (`D13`). |
| `room:leave` | `{}` | Any | Leaves active room; transfers host or marks active racer DNF. |
| `host:settings` | `{ mode?, maxPlayers? }` | Private host | Updates `mode` and/or `maxPlayers` (`2–8`) while `WAITING`. |
| `host:start` | `{}` | Private host | Starts 5s countdown with `>= 2` racers. |
| `host:kick` | `{ userId }` | Private host | Kicks target, adds to `bannedUserIds`, emits `room:kicked`. |
| `practice:start` | `{ textId?, mode?, ghost?, stopOnError? }` | `RACER` | Spawns private `PRACTICE` grid (`3s` countdown, optional PB/TOP/synthetic ghost, `D8`). |
| `race:keys` | `{ raceId, seq, keys:[{k,t}] }` | Active racer | Token-bucket rate limited (`10 batches/s`, max `60 keys/batch`). Buffers by `seq`, enforces `D3` clock bounds, advances engine incrementally. |
| `race:signal` | `{ raceId, type:'paste'|'blur'|'focus', t }` | Active racer | Records client telemetry evidence (`D19`). |
| `auth:renew` | `{ token }` | Any | Rotates socket JWT without disconnecting mid-race (`D16`). |

## Server -> Client Events
- `time:pong` `{ t0, serverNow }`
- `room:state` `{ roomId, code, type, isPrivate, mode, maxPlayers, status, hostId, raceId, textId, totalChars, startAt, matchmakingEndsAt, nextRaceAt, participants[], spectators[] }` (never text body)
- `race:countdown` `{ raceId, startAt }`
- `race:start` `{ raceId, text, mode, stopOnError, startAt, trackProfile }` (**racers only**, emitted `TEXT_LEAD_MS = 250ms` before `startAt`, `D1`/`D21`)
- `race:track` `{ raceId, trackProfile, startAt }` (**spectators only**, emitted alongside `race:start`, **zero characters**)
- `race:progress` `{ raceId, racers:[{ userId, pos, wpm, done, finished, connected, dc? }] }` (`10 Hz`, delta-only, includes server ghost)
- `race:result` `{ raceId, place, rank, netWpm, grossWpm, acc, timeMs, dnf, flagged, reasons[], verified, isPersonalBest, breakdown, claimToken? }` (private per racer)
- `race:final` `{ raceId, results[], nextRaceAt }` (public room standings)
- `room:kicked` `{ code, reason }`
- `room:error` `{ code, message }`
- `auth:expiring` `{ expiresAt }` (~60s before JWT expiry)
- `server:shutdown` `{ reason }`

## Worked Race Sequence
```
Client A & B ──(room:join / room:quick)──> RoomManager (status: WAITING)
RoomManager ──(countdown start)──────────> io.emit(race:countdown { raceId, startAt })
  [at startAt - 250ms]:
  ├─ Racers ──────────────────────────────< race:start { text, trackProfile, startAt }
  └─ Spectators ──────────────────────────< race:track { trackProfile, startAt }   (NO text)
  [at startAt .. finish, 10 Hz]:
  Clients ──(race:keys 200ms batches)────> RaceRunner (D3 + engine.applyKeyMut)
  ProgressTicker ─────────────────────────< race:progress (delta racers + server ghost)
  [finish / RACE_END_AFTER_FIRST_MS / RACE_HARD_CAP_MS]:
  RaceRunner ──(wait 2s seq settle)──────> Persist (Race/Result/Keystroke/PB/Flag)
  ├─ Per Racer ───────────────────────────< race:result (with private breakdown + reasons)
  └─ Room ────────────────────────────────< race:final (public standings)
  [+8s RESULTS_WINDOW_MS]: Room resets to WAITING, promotes spectators.
```
