import { z } from 'zod';
import { AppError } from '../../utils/AppError.js';
import { ERROR_CODES } from '../../utils/errorCodes.js';
import { serializeRoomState } from '../roomManager.js';

const quickSchema = z.object({
  mode: z.string().trim().default('QUOTES'),
  difficulty: z.enum(['ANY', 'EASY', 'MEDIUM', 'HARD']).default('ANY'),
});
const joinSchema = z.object({ code: z.string().trim().min(4).max(12) });
const leaveSchema = z.object({ code: z.string().trim().optional() }).optional();

export function toSocketError(err) {
  if (err instanceof AppError) {
    return { code: err.code, message: err.message };
  }
  return { code: ERROR_CODES.UNKNOWN, message: err?.message || 'Unexpected socket error.' };
}

export function registerRoomHandlers(socket, { io, roomManager, userSockets, onRejoinRace }) {
  function replyErr(ack, err) {
    const error = toSocketError(err);
    socket.emit('room:error', error);
    if (typeof ack === 'function') ack({ ok: false, error });
  }

  socket.on('room:quick', (raw, ack) => {
    try {
      if (socket.user.role === 'ADMIN') {
        throw new AppError({
          code: ERROR_CODES.FORBIDDEN,
          httpStatus: 403,
          message: 'Admins cannot race.',
        });
      }
      const parsed = quickSchema.safeParse(raw || {});
      if (!parsed.success) {
        throw new AppError({ code: ERROR_CODES.VALIDATION_ERROR, httpStatus: 400, message: 'Invalid mode.' });
      }
      const room = roomManager.quickRace({
        user: socket.user,
        mode: parsed.data.mode,
        difficulty: parsed.data.difficulty,
      });
      socket.join(`room:${room.code}`);
      const state = serializeRoomState(room);
      if (typeof ack === 'function') ack({ ok: true, data: state });
    } catch (err) {
      replyErr(ack, err);
    }
  });

  socket.on('room:join', async (raw, ack) => {
    try {
      if (socket.user.role === 'ADMIN') {
        throw new AppError({
          code: ERROR_CODES.FORBIDDEN,
          httpStatus: 403,
          message: 'Admins cannot join race grids.',
        });
      }
      const parsed = joinSchema.safeParse(raw || {});
      if (!parsed.success) {
        throw new AppError({ code: ERROR_CODES.VALIDATION_ERROR, httpStatus: 400, message: 'Invalid room code.' });
      }
      const { room, rejoined, isSpectator } = await roomManager.joinRoom({
        code: parsed.data.code,
        user: socket.user,
      });
      socket.join(`room:${room.code}`);
      if (rejoined) {
        onRejoinRace?.(socket, room, isSpectator);
      } else if (isSpectator && room.race?.trackProfile) {
        socket.emit('race:track', {
          raceId: room.race.raceId,
          trackProfile: room.race.trackProfile,
          startAt: room.race.startAt,
        });
      }
      const state = serializeRoomState(room);
      if (typeof ack === 'function') ack({ ok: true, data: state });
    } catch (err) {
      replyErr(ack, err);
    }
  });

  socket.on('room:leave', (raw, ack) => {
    try {
      const parsed = leaveSchema.safeParse(raw);
      const code =
        (parsed.success && parsed.data?.code) || roomManager.getUserRoomCode(socket.user.id);
      if (code) {
        socket.leave(`room:${String(code).toUpperCase()}`);
        roomManager.leaveRoom({ code, userId: socket.user.id });
      }
      if (typeof ack === 'function') ack({ ok: true, data: { left: true } });
    } catch (err) {
      replyErr(ack, err);
    }
  });

  socket.on('disconnect', () => {
    const active = userSockets.get(socket.user.id);
    if (active && active.id === socket.id) {
      userSockets.delete(socket.user.id);
      roomManager.handleDisconnect(socket.user.id);
    }
    io.to(`user:${socket.user.id}`).emit('noop'); // no-op safety
  });
}
