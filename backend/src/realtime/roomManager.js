import crypto from 'node:crypto';
import { CONSTANTS } from '../config/constants.js';
import { normalizeMode } from '../domain/textRules.js';
import { AppError } from '../utils/AppError.js';
import { ERROR_CODES } from '../utils/errorCodes.js';

const LEGAL_TRANSITIONS = {
  WAITING: new Set(['COUNTDOWN']),
  COUNTDOWN: new Set(['RUNNING', 'WAITING']),
  RUNNING: new Set(['FINISHED', 'WAITING']),
  FINISHED: new Set(['WAITING']),
};

/**
 * Enforce room state machine transitions (`WAITING -> COUNTDOWN -> RUNNING -> FINISHED -> WAITING`).
 */
export function transitionRoomStatus(room, nextStatus) {
  const allowed = LEGAL_TRANSITIONS[room.status];
  if (!allowed || !allowed.has(nextStatus)) {
    throw new AppError({
      code: ERROR_CODES.CONFLICT,
      httpStatus: 409,
      message: `Illegal room transition from ${room.status} to ${nextStatus}.`,
    });
  }
  room.status = nextStatus;
  return room.status;
}

export function generateRoomCode(rng = () => crypto.randomInt(0, CONSTANTS.ROOM_CODE_ALPHABET.length)) {
  let out = '';
  for (let i = 0; i < CONSTANTS.ROOM_CODE_LENGTH; i += 1) {
    out += CONSTANTS.ROOM_CODE_ALPHABET[rng()];
  }
  return out;
}

function normalizeDifficulty(raw = 'ANY') {
  const clean = String(raw || 'ANY').toUpperCase().trim();
  return CONSTANTS.ROOM_DIFFICULTIES.includes(clean) ? clean : 'ANY';
}

export function serializeRoomState(room) {
  return {
    roomId: room.id,
    code: room.code,
    type: room.type,
    isPrivate: room.type === 'PRIVATE',
    mode: room.mode,
    difficulty: room.difficulty || 'ANY',
    maxPlayers: room.maxPlayers,
    status: room.status,
    hostId: room.hostId,
    raceId: room.race?.raceId || null,
    textId: room.race?.textId || null,
    totalChars: room.race?.text?.length || null,
    startAt: room.race?.startAt || null,
    matchmakingEndsAt: room.matchmakingEndsAt || null,
    nextRaceAt: room.nextRaceAt || null,
    participants: room.participants.map((p) => {
      const rState = room.race?.racers?.get(p.userId);
      return {
        userId: p.userId,
        username: p.username,
        role: p.role,
        isGuest: p.role === 'GUEST',
        isGhost: Boolean(p.isGhost),
        isHost: p.userId === room.hostId,
        connected: p.connected,
        disconnectedAt: p.disconnectedAt || null,
        pos: rState?.engine?.position ?? 0,
        wpm: rState?.liveWpm ?? 0,
        finished: Boolean(rState?.engine?.finished || rState?.dnf),
        lastAcceptedSeq: rState?.lastAcceptedSeq ?? -1,
      };
    }),
    spectators: room.spectators.map((s) => ({
      userId: s.userId,
      username: s.username,
    })),
  };
}

/**
 * RoomManager owns room lifecycle, matchmaking, host controls, spectators, and timer cleanup.
 * Invariant (Rule 12): No `await` between capacity/status check and state mutation.
 */
export function createRoomManager({
  roomStore,
  roomRepo,
  clock = { now: () => Date.now(), setTimeout, clearTimeout, setInterval, clearInterval },
  onEmitRoomState,
  onStartCountdown,
  onRacerDisconnectGraceExpired,
}) {
  /** @type {Map<string, string>} userId -> active room code */
  const userActiveRoom = new Map();

  function clearRoomTimers(room) {
    if (room.waitTimer) {
      clock.clearTimeout(room.waitTimer);
      room.waitTimer = null;
      room.matchmakingEndsAt = null;
    }
    if (room.countdownTimer) {
      clock.clearTimeout(room.countdownTimer);
      room.countdownTimer = null;
    }
    if (room.leadTimer) {
      clock.clearTimeout(room.leadTimer);
      room.leadTimer = null;
    }
    if (room.hardCapTimer) {
      clock.clearTimeout(room.hardCapTimer);
      room.hardCapTimer = null;
    }
    if (room.firstFinishTimer) {
      clock.clearTimeout(room.firstFinishTimer);
      room.firstFinishTimer = null;
    }
    if (room.resultsTimer) {
      clock.clearTimeout(room.resultsTimer);
      room.resultsTimer = null;
    }
    if (room.progressInterval) {
      clock.clearInterval(room.progressInterval);
      room.progressInterval = null;
    }
    for (const p of room.participants) {
      if (p.graceTimer) {
        clock.clearTimeout(p.graceTimer);
        p.graceTimer = null;
      }
    }
  }

  function allocateUniqueCode() {
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const code = generateRoomCode();
      if (!roomStore.get(code)) return code;
    }
    throw new AppError({
      code: ERROR_CODES.UNKNOWN,
      httpStatus: 500,
      message: 'Failed to allocate unique room code.',
    });
  }

  function createRoomObject({
    code,
    type,
    hostId,
    mode,
    difficulty = 'ANY',
    maxPlayers,
    bannedUserIds = [],
  }) {
    return {
      id: crypto.randomUUID(),
      code,
      type,
      hostId,
      mode,
      difficulty: normalizeDifficulty(difficulty),
      maxPlayers,
      status: 'WAITING',
      participants: [],
      spectators: [],
      bannedUserIds: new Set(bannedUserIds),
      recentTextIds: [],
      race: null,
      waitTimer: null,
      matchmakingEndsAt: null,
      countdownTimer: null,
      leadTimer: null,
      hardCapTimer: null,
      firstFinishTimer: null,
      resultsTimer: null,
      progressInterval: null,
      nextRaceAt: null,
    };
  }

  function schedulePublicWaitIfNeeded(room) {
    if (room.type !== 'PUBLIC' || room.status !== 'WAITING') return;

    if (room.participants.length >= room.maxPlayers) {
      clearWaitTimer(room);
      onStartCountdown?.(room, { vsGhost: false });
      return;
    }

    if (room.participants.length >= 2 && !room.waitTimer) {
      room.matchmakingEndsAt = clock.now() + CONSTANTS.PUBLIC_WAIT_MS;
      room.waitTimer = clock.setTimeout(() => {
        room.waitTimer = null;
        room.matchmakingEndsAt = null;
        if (room.status !== 'WAITING') return;
        const connectedCount = room.participants.filter((p) => p.connected && !p.isGhost).length;
        if (connectedCount >= 2) {
          onStartCountdown?.(room, { vsGhost: false });
        } else if (connectedCount === 1) {
          onStartCountdown?.(room, { vsGhost: true });
        }
      }, CONSTANTS.PUBLIC_WAIT_MS);
    } else if (room.participants.length === 1 && !room.waitTimer) {
      // Single racer fallback timer (D11): launch with server ghost if nobody else joins in 10s
      room.matchmakingEndsAt = clock.now() + CONSTANTS.PUBLIC_WAIT_MS;
      room.waitTimer = clock.setTimeout(() => {
        room.waitTimer = null;
        room.matchmakingEndsAt = null;
        if (room.status !== 'WAITING') return;
        const connectedCount = room.participants.filter((p) => p.connected && !p.isGhost).length;
        if (connectedCount >= 2) {
          onStartCountdown?.(room, { vsGhost: false });
        } else if (connectedCount === 1) {
          onStartCountdown?.(room, { vsGhost: true });
        }
      }, CONSTANTS.PUBLIC_WAIT_MS);
    }
  }

  function clearWaitTimer(room) {
    if (room.waitTimer) {
      clock.clearTimeout(room.waitTimer);
      room.waitTimer = null;
      room.matchmakingEndsAt = null;
    }
  }

  function destroyRoomIfEmpty(room) {
    const anyHuman = room.participants.some((p) => !p.isGhost) || room.spectators.length > 0;
    if (!anyHuman) {
      clearRoomTimers(room);
      roomStore.delete(room.code);
      return true;
    }
    return false;
  }

  return {
    getRoom(code) {
      return roomStore.get(code);
    },

    listRooms() {
      return roomStore.list();
    },

    getUserRoomCode(userId) {
      return userActiveRoom.get(String(userId)) || null;
    },

    registerPracticeRoom(room, userId) {
      roomStore.set(room.code, room);
      userActiveRoom.set(String(userId), room.code);
      return room;
    },

    async createPrivateRoom({ hostId, mode = 'QUOTES', difficulty = 'ANY', maxPlayers = 4 }) {
      const normalizedMode = normalizeMode(mode);
      const normalizedDiff = normalizeDifficulty(difficulty);
      const code = allocateUniqueCode();
      const room = createRoomObject({
        code,
        type: 'PRIVATE',
        hostId: String(hostId),
        mode: normalizedMode,
        difficulty: normalizedDiff,
        maxPlayers,
      });
      roomStore.set(code, room);
      if (roomRepo) {
        await roomRepo.createPrivate({
          code,
          hostId: String(hostId),
          mode: normalizedMode,
          difficulty: normalizedDiff,
          maxPlayers,
        });
      }
      return room;
    },

    /**
     * Synchronous seat reservation for Quick Race (no await between check and mutation).
     */
    quickRace({ user, mode = 'QUOTES', difficulty = 'ANY' }) {
      const normalizedMode = normalizeMode(mode);
      const normalizedDiff = normalizeDifficulty(difficulty);
      // Leave prior room if user is switching grids
      const prevCode = userActiveRoom.get(user.id);
      if (prevCode) {
        this.leaveRoom({ code: prevCode, userId: user.id });
      }

      let room = roomStore.findPublicWaiting(normalizedMode, normalizedDiff);
      if (!room) {
        const code = allocateUniqueCode();
        room = createRoomObject({
          code,
          type: 'PUBLIC',
          hostId: user.id,
          mode: normalizedMode,
          difficulty: normalizedDiff,
          maxPlayers: CONSTANTS.MAX_ROOM_SIZE,
        });
        roomStore.set(code, room);
      }

      // Synchronous seat add
      room.participants.push({
        userId: user.id,
        username: user.username,
        role: user.role,
        isGhost: false,
        connected: true,
        joinedAt: clock.now(),
        disconnectedAt: null,
        graceTimer: null,
      });
      userActiveRoom.set(user.id, room.code);

      schedulePublicWaitIfNeeded(room);
      onEmitRoomState?.(room);
      return room;
    },

    /**
     * Join an existing room by code (hydrates persisted private room if needed).
     */
    async joinRoom({ code, user }) {
      const upper = String(code || '').toUpperCase().trim();
      let room = roomStore.get(upper);

      if (!room && roomRepo) {
        const persisted = await roomRepo.findByCode(upper);
        if (persisted) {
          // Re-check synchronously after await in case another request populated it
          room = roomStore.get(upper);
          if (!room) {
            room = createRoomObject({
              code: persisted.code,
              type: persisted.type,
              hostId: persisted.hostId,
              mode: persisted.mode,
              difficulty: persisted.difficulty || 'ANY',
              maxPlayers: persisted.maxPlayers,
              bannedUserIds: persisted.bannedUserIds || [],
            });
            roomStore.set(upper, room);
          }
        }
      }

      if (!room) {
        throw new AppError({
          code: ERROR_CODES.ROOM_NOT_FOUND,
          httpStatus: 404,
          message: 'Room not found.',
        });
      }

      if (room.bannedUserIds.has(user.id)) {
        throw new AppError({
          code: ERROR_CODES.FORBIDDEN,
          httpStatus: 403,
          message: 'You were kicked from this room.',
        });
      }

      // Reconnect / takeover check for existing participant (D13)
      const existing = room.participants.find((p) => p.userId === user.id);
      if (existing) {
        existing.connected = true;
        existing.disconnectedAt = null;
        if (existing.graceTimer) {
          clock.clearTimeout(existing.graceTimer);
          existing.graceTimer = null;
        }
        userActiveRoom.set(user.id, room.code);
        onEmitRoomState?.(room);
        return { room, rejoined: true, isSpectator: false };
      }

      // Check existing spectator
      if (room.spectators.some((s) => s.userId === user.id)) {
        userActiveRoom.set(user.id, room.code);
        return { room, rejoined: true, isSpectator: true };
      }

      // Ensure unique guest nickname inside room (D14)
      if (
        user.role === 'GUEST' &&
        room.participants.some((p) => p.username.toLowerCase() === user.username.toLowerCase())
      ) {
        throw new AppError({
          code: ERROR_CODES.CONFLICT,
          httpStatus: 409,
          message: 'Nickname already in use in this room.',
        });
      }

      // Leave previous room if any
      const prevCode = userActiveRoom.get(user.id);
      if (prevCode && prevCode !== room.code) {
        this.leaveRoom({ code: prevCode, userId: user.id });
      }

      // Joining during COUNTDOWN/RUNNING/FINISHED makes caller a spectator
      if (room.status !== 'WAITING') {
        room.spectators.push({ userId: user.id, username: user.username, role: user.role });
        userActiveRoom.set(user.id, room.code);
        onEmitRoomState?.(room);
        return { room, rejoined: false, isSpectator: true };
      }

      if (room.participants.length >= room.maxPlayers) {
        throw new AppError({
          code: ERROR_CODES.ROOM_FULL,
          httpStatus: 409,
          message: 'Room is full.',
        });
      }

      room.participants.push({
        userId: user.id,
        username: user.username,
        role: user.role,
        isGhost: false,
        connected: true,
        joinedAt: clock.now(),
        disconnectedAt: null,
        graceTimer: null,
      });
      userActiveRoom.set(user.id, room.code);

      if (room.type === 'PUBLIC') schedulePublicWaitIfNeeded(room);
      onEmitRoomState?.(room);
      return { room, rejoined: false, isSpectator: false };
    },

    leaveRoom({ code, userId }) {
      const room = roomStore.get(code);
      if (!room) return;
      if (userActiveRoom.get(userId) === room.code) {
        userActiveRoom.delete(userId);
      }

      const pIdx = room.participants.findIndex((p) => p.userId === userId);
      if (pIdx !== -1) {
        const [removed] = room.participants.splice(pIdx, 1);
        if (removed.graceTimer) clock.clearTimeout(removed.graceTimer);
        if (room.hostId === userId) {
          const nextHost = room.participants.find((p) => !p.isGhost && p.connected);
          if (nextHost) room.hostId = nextHost.userId;
        }
      }

      room.spectators = room.spectators.filter((s) => s.userId !== userId);

      if (!destroyRoomIfEmpty(room)) {
        if (room.type === 'PUBLIC' && room.status === 'WAITING' && room.participants.length === 0) {
          clearWaitTimer(room);
        }
        onEmitRoomState?.(room);
      }
    },

    handleDisconnect(userId) {
      const code = userActiveRoom.get(userId);
      if (!code) return;
      const room = roomStore.get(code);
      if (!room) {
        userActiveRoom.delete(userId);
        return;
      }

      if (room.status === 'WAITING' || room.status === 'FINISHED') {
        this.leaveRoom({ code, userId });
        return;
      }

      // During COUNTDOWN / RUNNING: mark disconnected & start 15s grace timer (D13)
      const p = room.participants.find((x) => x.userId === userId);
      if (p) {
        p.connected = false;
        p.disconnectedAt = clock.now();
        if (p.graceTimer) clock.clearTimeout(p.graceTimer);
        p.graceTimer = clock.setTimeout(() => {
          p.graceTimer = null;
          onRacerDisconnectGraceExpired?.(room, userId);
        }, CONSTANTS.DISCONNECT_GRACE_MS);
        onEmitRoomState?.(room);
      } else {
        room.spectators = room.spectators.filter((s) => s.userId !== userId);
        onEmitRoomState?.(room);
      }
    },

    updateHostSettings({ code, userId, mode, difficulty, maxPlayers }) {
      const room = roomStore.get(code);
      if (!room) throw new AppError({ code: ERROR_CODES.ROOM_NOT_FOUND, httpStatus: 404, message: 'Room not found.' });
      if (room.type !== 'PRIVATE' || room.hostId !== userId) {
        throw new AppError({ code: ERROR_CODES.FORBIDDEN, httpStatus: 403, message: 'Host privilege required.' });
      }
      if (room.status !== 'WAITING') {
        throw new AppError({ code: ERROR_CODES.RACE_IN_PROGRESS, httpStatus: 409, message: 'Cannot change settings mid-race.' });
      }
      if (mode) room.mode = normalizeMode(mode);
      if (difficulty) room.difficulty = normalizeDifficulty(difficulty);
      if (typeof maxPlayers === 'number') {
        room.maxPlayers = Math.max(
          Math.max(CONSTANTS.MIN_ROOM_SIZE, room.participants.length),
          Math.min(CONSTANTS.MAX_ROOM_SIZE, maxPlayers)
        );
      }
      onEmitRoomState?.(room);
      return room;
    },

    startHostRace({ code, userId }) {
      const room = roomStore.get(code);
      if (!room) throw new AppError({ code: ERROR_CODES.ROOM_NOT_FOUND, httpStatus: 404, message: 'Room not found.' });
      if (room.type !== 'PRIVATE' || room.hostId !== userId) {
        throw new AppError({ code: ERROR_CODES.FORBIDDEN, httpStatus: 403, message: 'Host privilege required.' });
      }
      if (room.status !== 'WAITING') {
        throw new AppError({ code: ERROR_CODES.RACE_IN_PROGRESS, httpStatus: 409, message: 'Race already started.' });
      }
      const humans = room.participants.filter((p) => !p.isGhost && p.connected);
      onStartCountdown?.(room, { vsGhost: humans.length <= 1 });
      return room;
    },

    async kickPlayer({ code, hostId, targetUserId }) {
      const room = roomStore.get(code);
      if (!room) throw new AppError({ code: ERROR_CODES.ROOM_NOT_FOUND, httpStatus: 404, message: 'Room not found.' });
      if (room.type !== 'PRIVATE' || room.hostId !== hostId) {
        throw new AppError({ code: ERROR_CODES.FORBIDDEN, httpStatus: 403, message: 'Host privilege required.' });
      }
      if (targetUserId === hostId) {
        throw new AppError({ code: ERROR_CODES.VALIDATION_ERROR, httpStatus: 400, message: 'Host cannot kick self.' });
      }
      room.bannedUserIds.add(targetUserId);
      if (roomRepo) await roomRepo.addBan(room.code, targetUserId);
      this.leaveRoom({ code: room.code, userId: targetUserId });
      return room;
    },

    promoteSpectatorsToRacers(room) {
      while (room.spectators.length > 0 && room.participants.length < room.maxPlayers) {
        const spec = room.spectators.shift();
        room.participants.push({
          userId: spec.userId,
          username: spec.username,
          role: spec.role,
          isGhost: false,
          connected: true,
          joinedAt: clock.now(),
          disconnectedAt: null,
          graceTimer: null,
        });
      }
    },

    clearAllRooms() {
      for (const room of roomStore.list()) {
        clearRoomTimers(room);
      }
      roomStore.clear();
      userActiveRoom.clear();
    },

    clearRoomTimers,
  };
}
