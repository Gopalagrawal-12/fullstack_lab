import { z } from 'zod';
import { AppError } from '../../utils/AppError.js';
import { ERROR_CODES } from '../../utils/errorCodes.js';
import { serializeRoomState } from '../roomManager.js';
import { toSocketError } from './room.js';

const settingsSchema = z.object({
  code: z.string().trim().optional(),
  mode: z.string().trim().optional(),
  difficulty: z.enum(['ANY', 'EASY', 'MEDIUM', 'HARD']).optional(),
  maxPlayers: z.number().int().min(2).max(8).optional(),
});

const startSchema = z.object({ code: z.string().trim().optional() }).optional();
const kickSchema = z.object({
  code: z.string().trim().optional(),
  userId: z.string().trim().min(1),
});

export function registerHostHandlers(socket, { io, roomManager, userSockets }) {
  function resolveCode(explicitCode) {
    const code = explicitCode || roomManager.getUserRoomCode(socket.user.id);
    if (!code) {
      throw new AppError({
        code: ERROR_CODES.ROOM_NOT_FOUND,
        httpStatus: 404,
        message: 'Active room not found.',
      });
    }
    return code;
  }

  function replyErr(ack, err) {
    const error = toSocketError(err);
    socket.emit('room:error', error);
    if (typeof ack === 'function') ack({ ok: false, error });
  }

  socket.on('host:settings', (raw, ack) => {
    try {
      const parsed = settingsSchema.safeParse(raw || {});
      if (!parsed.success) {
        throw new AppError({ code: ERROR_CODES.VALIDATION_ERROR, httpStatus: 400, message: 'Invalid host settings.' });
      }
      const code = resolveCode(parsed.data.code);
      const room = roomManager.updateHostSettings({
        code,
        userId: socket.user.id,
        mode: parsed.data.mode,
        difficulty: parsed.data.difficulty,
        maxPlayers: parsed.data.maxPlayers,
      });
      if (typeof ack === 'function') ack({ ok: true, data: serializeRoomState(room) });
    } catch (err) {
      replyErr(ack, err);
    }
  });

  socket.on('host:start', (raw, ack) => {
    try {
      const parsed = startSchema.safeParse(raw);
      const code = resolveCode(parsed.success ? parsed.data?.code : undefined);
      const room = roomManager.startHostRace({ code, userId: socket.user.id });
      if (typeof ack === 'function') ack({ ok: true, data: serializeRoomState(room) });
    } catch (err) {
      replyErr(ack, err);
    }
  });

  socket.on('host:kick', async (raw, ack) => {
    try {
      const parsed = kickSchema.safeParse(raw || {});
      if (!parsed.success) {
        throw new AppError({ code: ERROR_CODES.VALIDATION_ERROR, httpStatus: 400, message: 'Invalid kick target.' });
      }
      const code = resolveCode(parsed.data.code);
      await roomManager.kickPlayer({
        code,
        hostId: socket.user.id,
        targetUserId: parsed.data.userId,
      });

      const targetSock = userSockets.get(parsed.data.userId);
      if (targetSock) {
        targetSock.leave(`room:${code}`);
        targetSock.emit('room:kicked', { code, reason: 'Removed from room by host.' });
      }
      io.to(`room:${code}`).emit('room:state', serializeRoomState(roomManager.getRoom(code)));
      if (typeof ack === 'function') ack({ ok: true, data: { kicked: parsed.data.userId } });
    } catch (err) {
      replyErr(ack, err);
    }
  });
}
