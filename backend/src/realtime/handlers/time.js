import { z } from 'zod';

const pingSchema = z.object({
  t0: z.number(),
});

/**
 * Pure synchronous clock ping handler (zero async work so RTT stays minimal).
 */
export function registerTimeHandler(socket, { clock = { now: () => Date.now() } } = {}) {
  socket.on('time:ping', (raw, ack) => {
    const parsed = pingSchema.safeParse(raw || {});
    const t0 = parsed.success ? parsed.data.t0 : 0;
    const serverNow = clock.now();
    const payload = { t0, serverNow };
    socket.emit('time:pong', payload);
    if (typeof ack === 'function') {
      ack({ ok: true, data: payload });
    }
  });
}
