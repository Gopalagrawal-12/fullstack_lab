import { z } from 'zod';
import { CONSTANTS } from '../../config/constants.js';
import { ERROR_CODES } from '../../utils/errorCodes.js';

const keyEventSchema = z.object({
  k: z
    .string()
    .refine(
      (v) => v === 'Backspace' || v === 'Enter' || v.length === 1,
      'Single char, Backspace, or Enter only (D5/D20).'
    ),
  t: z.number().finite().min(0).max(CONSTANTS.RACE_HARD_CAP_MS + 60_000),
});

const batchSchema = z.object({
  raceId: z.string().min(1),
  seq: z.number().int().min(0),
  keys: z.array(keyEventSchema).max(CONSTANTS.MAX_BATCH_KEYS),
  final: z.boolean().optional(),
});

const signalSchema = z.object({
  raceId: z.string().min(1),
  type: z.enum(['paste', 'blur', 'focus', 'ime']),
  t: z.number().finite().min(0),
});

export function registerRaceHandlers(socket, { roomManager, rateLimiter, raceRunner, metricsService }) {
  socket.on('race:keys', (raw, ack) => {
    if (rateLimiter) {
      const rl = rateLimiter.consume(socket.id);
      if (!rl.allowed) {
        const code = roomManager.getUserRoomCode(socket.user.id);
        const room = code ? roomManager.getRoom(code) : null;
        const racer = room?.race?.racers?.get(socket.user.id);
        if (racer) racer.seqViolations += 1;

        metricsService?.recordEvent({
          level: 'warn',
          channel: 'SOCKET',
          event: 'race:keys_rate_limited',
          code: ERROR_CODES.RATE_LIMITED,
          detail: `${socket.user.username} strikes=${rl.strikes}`,
        });

        socket.emit('room:error', {
          code: ERROR_CODES.RATE_LIMITED,
          message: 'Keystroke batch rate limit exceeded.',
        });
        if (typeof ack === 'function') {
          ack({ ok: false, error: { code: ERROR_CODES.RATE_LIMITED, message: 'Rate limited.' } });
        }
        if (rl.strikes >= 10) {
          socket.disconnect(true);
        }
        return;
      }
    }

    const parsed = batchSchema.safeParse(raw || {});
    if (!parsed.success) {
      const err = { code: ERROR_CODES.VALIDATION_ERROR, message: 'Invalid keystroke batch.' };
      socket.emit('room:error', err);
      if (typeof ack === 'function') ack({ ok: false, error: err });
      return;
    }

    const result = raceRunner.ingestKeysBatch(socket, parsed.data);
    if (typeof ack === 'function') ack(result);
  });

  socket.on('race:signal', (raw, ack) => {
    const parsed = signalSchema.safeParse(raw || {});
    if (parsed.success) {
      raceRunner.ingestSignal(socket, parsed.data);
    }
    if (typeof ack === 'function') ack({ ok: parsed.success });
  });
}
