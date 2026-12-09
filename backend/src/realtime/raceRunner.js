import mongoose from 'mongoose';
import { CONSTANTS } from '../config/constants.js';
import { applyKeyMut, init, replay } from '../domain/typingEngine.js';
import { scoreEngineResult } from '../domain/scoring.js';
import { computeBreakdown } from '../domain/breakdown.js';
import { buildTrackProfile } from '../domain/trackProfile.js';
import { analyse } from '../domain/anticheat/analyse.js';
import { logger } from '../utils/logger.js';
import { transitionRoomStatus, serializeRoomState } from './roomManager.js';
import { startProgressTicker } from './progressTicker.js';

/**
 * Orchestrates countdown scheduling, text lead emission (D1/D21), batch ingestion (D3/D4/D5),
 * finish rules (D12), disconnect DNF (D13), replay grading, and result persistence.
 */
export function createRaceRunner({
  roomManager,
  textRepo,
  ghostService,
  resultService,
  metricsService,
  getSocketCtx,
  clock = { now: () => Date.now(), setTimeout, clearTimeout, setInterval, clearInterval },
}) {
  function emitToRoom(room, event, payload) {
    const io = getSocketCtx()?.io;
    if (io) io.to(`room:${room.code}`).emit(event, payload);
  }

  function emitToUser(userId, event, payload) {
    const ctx = getSocketCtx();
    const sock = ctx?.userSockets?.get(String(userId));
    if (sock && sock.connected) sock.emit(event, payload);
  }

  function emitRoomState(room) {
    emitToRoom(room, 'room:state', serializeRoomState(room));
  }

  async function startCountdown(room, { vsGhost = false, practiceConfig = null } = {}) {
    if (room.status !== 'WAITING') return;
    roomManager.clearRoomTimers(room);

    const textDoc = practiceConfig?.textId
      ? await textRepo.findById(practiceConfig.textId)
      : await textRepo.pickRandomActive(
          room.mode,
          room.recentTextIds.slice(-CONSTANTS.RECENT_ROOM_TEXTS_EXCLUDE),
          room.difficulty || 'ANY'
        );

    if (!textDoc || textDoc.status !== 'ACTIVE') {
      emitToRoom(room, 'room:error', {
        code: 'NOT_FOUND',
        message: 'No active texts available for this mode.',
      });
      return;
    }

    // Re-check room status after async DB call
    if (room.status !== 'WAITING') return;

    room.recentTextIds.push(textDoc._id);
    if (room.recentTextIds.length > 10) room.recentTextIds.shift();

    const stopOnError = practiceConfig?.stopOnError ?? true;
    const countdownMs =
      room.type === 'PRACTICE' ? CONSTANTS.PRACTICE_COUNTDOWN_MS : CONSTANTS.COUNTDOWN_MS;
    const now = clock.now();
    const startAt = now + countdownMs;
    const raceId = new mongoose.Types.ObjectId().toString();
    const trackProfile = buildTrackProfile(textDoc.body, room.mode, CONSTANTS);

    const racers = new Map();
    for (const p of room.participants) {
      racers.set(p.userId, {
        userId: p.userId,
        username: p.username,
        isGuest: p.role === 'GUEST',
        isGhost: false,
        connected: p.connected,
        engine: init(textDoc.body, { mode: room.mode, stopOnError }),
        pendingBatches: new Map(),
        expectedSeq: 0,
        lastAcceptedSeq: -1,
        allKeys: [],
        signals: [],
        seqViolations: 0,
        clockTamperCount: 0,
        lastT: -1,
        dnf: false,
        liveWpm: 0,
        lastBroadcastPos: 0,
        lastBroadcastWpm: 0,
        lastBroadcastDone: false,
        lastBroadcastConnected: true,
      });
    }

    let ghostMeta = null;
    const wantGhost =
      vsGhost || (practiceConfig?.ghost && practiceConfig.ghost !== 'none');
    if (wantGhost && ghostService) {
      const ghostData = await ghostService.loadGhostKeys({
        userId: room.participants[0]?.userId,
        textDoc,
        source: practiceConfig?.ghost || 'TOP',
      });
      const ghostId = `ghost_${raceId.slice(-6)}`;
      ghostMeta = { userId: ghostId, username: ghostData.username };
      if (!room.participants.some((p) => p.isGhost)) {
        room.participants.push({
          userId: ghostId,
          username: ghostData.username,
          role: 'RACER',
          isGhost: true,
          connected: true,
          joinedAt: now,
        });
      }
      racers.set(ghostId, {
        userId: ghostId,
        username: ghostData.username,
        isGuest: false,
        isGhost: true,
        connected: true,
        ghostKeys: ghostData.keys,
        ghostCursor: 0,
        engine: init(textDoc.body, { mode: room.mode, stopOnError: true }),
        allKeys: ghostData.keys,
        signals: [],
        dnf: false,
        liveWpm: 0,
      });
    }

    room.race = {
      raceId,
      textId: String(textDoc._id),
      textDoc,
      text: textDoc.body,
      mode: room.mode,
      stopOnError,
      trackProfile,
      startAt,
      vsGhost: Boolean(wantGhost),
      racers,
      finishingPromise: null,
      firstFinisherSeen: false,
    };

    transitionRoomStatus(room, 'COUNTDOWN');
    emitRoomState(room);
    emitToRoom(room, 'race:countdown', { raceId, startAt });

    // Schedule text lead emission (TEXT_LEAD_MS = 250ms before startAt)
    const leadDelay = Math.max(0, startAt - CONSTANTS.TEXT_LEAD_MS - clock.now());
    room.leadTimer = clock.setTimeout(() => {
      if (!room.race || room.race.raceId !== raceId) return;
      for (const p of room.participants) {
        if (!p.isGhost) {
          emitToUser(p.userId, 'race:start', {
            raceId,
            text: textDoc.body,
            mode: room.mode,
            stopOnError,
            startAt,
            trackProfile,
            ghost: ghostMeta,
          });
        }
      }
      for (const spec of room.spectators) {
        emitToUser(spec.userId, 'race:track', {
          raceId,
          trackProfile,
          startAt,
        });
      }
    }, leadDelay);

    // Schedule GO -> RUNNING
    const goDelay = Math.max(0, startAt - clock.now());
    room.countdownTimer = clock.setTimeout(() => {
      if (!room.race || room.race.raceId !== raceId || room.status !== 'COUNTDOWN') return;
      transitionRoomStatus(room, 'RUNNING');
      emitRoomState(room);

      const io = getSocketCtx()?.io;
      if (io) startProgressTicker({ room, io, clock });

      room.hardCapTimer = clock.setTimeout(() => {
        if (room.race?.raceId === raceId && room.status === 'RUNNING') {
          scheduleFinishRace(room, { immediate: true });
        }
      }, CONSTANTS.RACE_HARD_CAP_MS);
    }, goDelay);
  }

  function drainOrderedBatches(racer, room) {
    while (racer.pendingBatches.has(racer.expectedSeq)) {
      const { keys, arrivalRel } = racer.pendingBatches.get(racer.expectedSeq);
      racer.pendingBatches.delete(racer.expectedSeq);
      racer.lastAcceptedSeq = racer.expectedSeq;
      racer.expectedSeq += 1;

      const sanitized = [];
      for (const ev of keys) {
        let t = Math.max(0, Math.round(ev.t));
        if (t > arrivalRel + CONSTANTS.CLOCK_FUTURE_TOLERANCE_MS) {
          racer.clockTamperCount += 1;
          t = arrivalRel;
        }
        if (t < racer.lastT) {
          racer.clockTamperCount += 1;
          t = racer.lastT;
        }
        racer.lastT = t;
        sanitized.push({ k: ev.k, t });
      }

      if (sanitized.length > 0) {
        const lastBatchT = sanitized[sanitized.length - 1].t;
        if (arrivalRel - lastBatchT > CONSTANTS.CLOCK_STALE_TOLERANCE_MS) {
          racer.clockTamperCount += 1;
        }
      }

      for (const ev of sanitized) {
        const res = applyKeyMut(racer.engine, ev);
        if (res.accepted) {
          racer.allKeys.push({ k: ev.k === 'Enter' ? '\n' : ev.k, t: ev.t });
        }
      }
      if (room?.race?.startAt && racer.engine.finished) break;
    }
  }

  function checkAllHumansDone(room) {
    if (!room.race || room.status !== 'RUNNING') return;
    let anyUnfinished = false;
    let anyFinished = false;

    for (const r of room.race.racers.values()) {
      if (r.isGhost) continue;
      if (r.engine.finished) anyFinished = true;
      else if (!r.dnf) anyUnfinished = true;
    }

    if (anyFinished && !room.race.firstFinisherSeen) {
      room.race.firstFinisherSeen = true;
      room.firstFinishTimer = clock.setTimeout(() => {
        if (room.status === 'RUNNING') scheduleFinishRace(room, { immediate: true });
      }, CONSTANTS.RACE_END_AFTER_FIRST_MS);
    }

    if (!anyUnfinished) {
      scheduleFinishRace(room, { immediate: false });
    }
  }

  function ingestKeysBatch(socket, { raceId, seq, keys }) {
    const startPerf = performance.now();
    const code = roomManager.getUserRoomCode(socket.user.id);
    const room = code ? roomManager.getRoom(code) : null;
    if (!room || !room.race || room.race.raceId !== raceId || room.status !== 'RUNNING') {
      return { ok: false, error: { code: 'RACE_IN_PROGRESS', message: 'Race not active.' } };
    }

    const racer = room.race.racers.get(socket.user.id);
    if (!racer || racer.dnf) {
      return { ok: false, error: { code: 'FORBIDDEN', message: 'Not an active racer.' } };
    }

    // Duplicate or already-processed seq
    if (seq < racer.expectedSeq || racer.pendingBatches.has(seq)) {
      return { ok: true, data: { ackSeq: racer.lastAcceptedSeq } };
    }

    // Record arrivalRel and drain in strict seq order before applying D3 timestamp checks
    const arrivalRel = Math.max(0, clock.now() - room.race.startAt);
    racer.pendingBatches.set(seq, { keys, arrivalRel });
    drainOrderedBatches(racer, room);

    if (metricsService) {
      metricsService.recordBatchLatency(performance.now() - startPerf);
    }

    checkAllHumansDone(room);
    return { ok: true, data: { ackSeq: racer.lastAcceptedSeq } };
  }

  function ingestSignal(socket, { raceId, type, t }) {
    const code = roomManager.getUserRoomCode(socket.user.id);
    const room = code ? roomManager.getRoom(code) : null;
    if (!room || !room.race || room.race.raceId !== raceId) return;
    const racer = room.race.racers.get(socket.user.id);
    if (racer) {
      racer.signals.push({ type, t: Math.max(0, Math.round(t)) });
    }
  }

  function handleGraceExpired(room, userId) {
    if (!room.race || room.status !== 'RUNNING') return;
    const racer = room.race.racers.get(userId);
    if (racer && !racer.engine.finished) {
      racer.dnf = true;
      checkAllHumansDone(room);
    }
    emitRoomState(room);
  }

  function scheduleFinishRace(room, { immediate = false } = {}) {
    if (!room.race || room.race.finishingPromise) return;
    const delay = immediate ? 0 : CONSTANTS.FINAL_SEQ_WAIT_MS;
    room.race.finishingPromise = clock.setTimeout(() => {
      finishRace(room).catch((err) => {
        logger.error({ err, raceId: room.race?.raceId }, 'finishRace failed');
      });
    }, delay);
  }

  async function finishRace(room) {
    if (!room.race || room.status !== 'RUNNING') return;
    const race = room.race;
    roomManager.clearRoomTimers(room);
    transitionRoomStatus(room, 'FINISHED');

    const endedAt = clock.now();
    const elapsed = Math.max(100, endedAt - race.startAt);
    const graded = [];

    for (const r of race.racers.values()) {
      // Drain any lingering out-of-order batches & detect sequence gaps
      if (!r.isGhost && r.pendingBatches?.size > 0) {
        const remaining = [...r.pendingBatches.entries()].sort((a, b) => a[0] - b[0]);
        for (const [bSeq, entry] of remaining) {
          if (bSeq !== r.expectedSeq) r.seqViolations += 1;
          r.expectedSeq = bSeq + 1;
          for (const ev of entry.keys || []) {
            r.allKeys.push({ k: ev.k === 'Enter' ? '\n' : ev.k, t: ev.t });
          }
        }
        r.pendingBatches.clear();
      }

      const sortedKeys = [...r.allKeys];
      const replayState = replay(race.text, sortedKeys, {
        mode: race.mode,
        stopOnError: r.isGhost ? true : race.stopOnError,
      });
      const score = scoreEngineResult(replayState, elapsed);
      if (r.dnf) score.dnf = true;

      const breakdown = computeBreakdown(race.text, replayState.acceptedKeys, replayState, r.signals);
      const anticheat = r.isGhost
        ? { flagged: false, reasons: [], score: 0, scores: {}, details: {} }
        : analyse(sortedKeys, score, r.signals, {
            seqViolations: r.seqViolations,
            clockTamperCount: r.clockTamperCount,
          });

      graded.push({
        userId: r.userId,
        username: r.username,
        isGuest: r.isGuest,
        isGhost: r.isGhost,
        position: replayState.position,
        keys: sortedKeys,
        score,
        breakdown,
        anticheat,
        place: null,
      });
    }

    // D6 Placement: ascending finishT among finishers, then DNF by position desc
    const finishers = graded
      .filter((g) => !g.score.dnf)
      .sort((a, b) => a.score.finishT - b.score.finishT);
    const dnfs = graded
      .filter((g) => g.score.dnf)
      .sort((a, b) => b.position - a.position);

    const ordered = [...finishers, ...dnfs];
    ordered.forEach((g, idx) => {
      g.place = idx + 1;
    });

    const extraPerUser = await resultService.persistFinishedRace({
      raceId: race.raceId,
      room,
      textDoc: race.textDoc,
      trackProfile: race.trackProfile,
      startAt: race.startAt,
      endedAt,
      vsGhost: race.vsGhost,
      gradedParticipants: ordered,
    });

    const leaderMs = finishers[0]?.score.finishT ?? null;
    const publicResults = ordered.map((g) => ({
      userId: g.userId,
      username: g.username,
      rank: g.place,
      place: g.place,
      netWpm: g.score.displayNetWpm,
      acc: g.score.displayAccuracy,
      timeMs: g.score.dnf ? null : g.score.finishT,
      gapMs:
        g.score.dnf || leaderMs === null ? null : Math.max(0, g.score.finishT - leaderMs),
      dnf: g.score.dnf,
      verified: !g.anticheat.flagged && !g.score.dnf,
      flagged: g.anticheat.flagged,
      isGhost: g.isGhost,
    }));

    const nextRaceAt = endedAt + CONSTANTS.RESULTS_WINDOW_MS;
    room.nextRaceAt = nextRaceAt;
    emitRoomState(room);

    // Private race:result per human racer
    for (const g of ordered) {
      if (g.isGhost) continue;
      const extra = extraPerUser[g.userId] || {};
      emitToUser(g.userId, 'race:result', {
        raceId: race.raceId,
        place: g.place,
        rank: g.place,
        netWpm: g.score.displayNetWpm,
        grossWpm: g.breakdown.grossWpm,
        acc: g.score.displayAccuracy,
        timeMs: g.score.finishT,
        dnf: g.score.dnf,
        flagged: g.anticheat.flagged,
        reasons: g.anticheat.reasons,
        verified: !g.anticheat.flagged && !g.score.dnf,
        isPersonalBest: Boolean(extra.isPersonalBest),
        breakdown: g.breakdown,
        ...(extra.claimToken ? { claimToken: extra.claimToken } : {}),
      });
    }

    emitToRoom(room, 'race:final', {
      raceId: race.raceId,
      results: publicResults,
      nextRaceAt,
    });

    // Reset room to WAITING after 8 s (D12)
    room.resultsTimer = clock.setTimeout(() => {
      room.resultsTimer = null;
      room.nextRaceAt = null;
      if (room.type === 'PRACTICE') {
        roomManager.clearRoomTimers(room);
        return;
      }
      room.participants = room.participants.filter((p) => !p.isGhost && p.connected);
      roomManager.promoteSpectatorsToRacers(room);
      room.race = null;
      if (room.participants.length === 0 && room.spectators.length === 0) {
        roomManager.clearRoomTimers(room);
      } else {
        transitionRoomStatus(room, 'WAITING');
        emitRoomState(room);
      }
    }, CONSTANTS.RESULTS_WINDOW_MS);
  }

  return {
    startCountdown,
    ingestKeysBatch,
    ingestSignal,
    handleGraceExpired,
    finishRace,
  };
}
