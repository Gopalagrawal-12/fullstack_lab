import { CONSTANTS } from '../config/constants.js';
import { applyKeyMut } from '../domain/typingEngine.js';
import { scoreEngineResult } from '../domain/scoring.js';

/**
 * 10 Hz progress ticker for an active RUNNING room.
 * Advances server-driven ghost engines, computes live netWpm, and emits `race:progress`
 * ONLY with racers whose state changed (never writes to MongoDB).
 */
export function startProgressTicker({
  room,
  io,
  clock = { now: () => Date.now(), setInterval, clearInterval },
}) {
  if (room.progressInterval) {
    clock.clearInterval(room.progressInterval);
  }

  room.progressInterval = clock.setInterval(() => {
    if (!room.race || room.status !== 'RUNNING') return;
    const elapsed = Math.max(0, clock.now() - room.race.startAt);
    const changed = [];

    for (const r of room.race.racers.values()) {
      if (r.isGhost && r.ghostKeys) {
        while (r.ghostCursor < r.ghostKeys.length && r.ghostKeys[r.ghostCursor].t <= elapsed) {
          applyKeyMut(r.engine, r.ghostKeys[r.ghostCursor]);
          r.ghostCursor += 1;
        }
      }

      const sc = scoreEngineResult(r.engine, elapsed);
      const pos = r.engine.position;
      const wpm = sc.displayNetWpm;
      const done = Boolean(r.engine.finished || r.dnf);
      const connected = r.isGhost ? true : r.connected;

      if (
        pos !== r.lastBroadcastPos ||
        wpm !== r.lastBroadcastWpm ||
        done !== r.lastBroadcastDone ||
        connected !== r.lastBroadcastConnected
      ) {
        r.lastBroadcastPos = pos;
        r.lastBroadcastWpm = wpm;
        r.lastBroadcastDone = done;
        r.lastBroadcastConnected = connected;
        r.liveWpm = wpm;
        changed.push({
          userId: r.userId,
          pos,
          wpm,
          done,
          finished: done,
          connected,
          ...(connected ? {} : { dc: true }),
        });
      }
    }

    if (changed.length > 0) {
      io.to(`room:${room.code}`).emit('race:progress', {
        raceId: room.race.raceId,
        racers: changed,
      });
    }
  }, CONSTANTS.PROGRESS_TICK_MS);
}
