import { z } from 'zod';
import { normalizeMode } from '../../domain/textRules.js';
import { ERROR_CODES } from '../../utils/errorCodes.js';

const practiceSchema = z.object({
  textId: z.string().optional(),
  mode: z.string().optional(),
  ghost: z.enum(['none', 'best', 'top', 'PB', 'TOP']).default('none'),
  ghostSource: z.enum(['none', 'best', 'top', 'PB', 'TOP']).optional(),
  stopOnError: z.boolean().default(true),
});

export function registerPracticeHandlers(socket, { roomManager, raceRunner }) {
  socket.on('practice:start', async (raw, ack) => {
    if (socket.user.role === 'GUEST') {
      const err = { code: ERROR_CODES.GUEST_NOT_ALLOWED, message: 'Racers only.' };
      if (typeof ack === 'function') ack({ ok: false, error: err });
      return;
    }
    if (socket.user.role === 'ADMIN') {
      const err = { code: ERROR_CODES.FORBIDDEN, message: 'Admins do not race.' };
      if (typeof ack === 'function') ack({ ok: false, error: err });
      return;
    }

    const parsed = practiceSchema.safeParse(raw || {});
    if (!parsed.success) {
      if (typeof ack === 'function') {
        ack({ ok: false, error: { code: ERROR_CODES.VALIDATION_ERROR, message: 'Invalid practice options.' } });
      }
      return;
    }

    const prevCode = roomManager.getUserRoomCode(socket.user.id);
    if (prevCode) {
      socket.leave(`room:${prevCode}`);
      roomManager.leaveRoom({ code: prevCode, userId: socket.user.id });
    }

    const mode = parsed.data.mode ? normalizeMode(parsed.data.mode) : 'QUOTES';
    const code = `PR${socket.user.id.slice(-4).toUpperCase()}`;
    const room = {
      id: `practice_${socket.user.id}`,
      code,
      type: 'PRACTICE',
      hostId: socket.user.id,
      mode,
      maxPlayers: 1,
      status: 'WAITING',
      participants: [
        {
          userId: socket.user.id,
          username: socket.user.username,
          role: socket.user.role,
          isGhost: false,
          connected: true,
          joinedAt: Date.now(),
        },
      ],
      spectators: [],
      bannedUserIds: new Set(),
      recentTextIds: [],
      race: null,
    };
    roomManager.registerPracticeRoom(room, socket.user.id);
    socket.join(`room:${code}`);

    await raceRunner.startCountdown(room, {
      practiceConfig: {
        textId: parsed.data.textId,
        ghost: parsed.data.ghostSource || parsed.data.ghost,
        stopOnError: parsed.data.stopOnError,
      },
    });

    if (typeof ack === 'function') {
      ack({
        ok: true,
        data: {
          raceId: room.race?.raceId,
          code,
          startAt: room.race?.startAt,
        },
      });
    }
  });
}
