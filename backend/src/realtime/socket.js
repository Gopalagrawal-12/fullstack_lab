import { Server } from 'socket.io';
import { z } from 'zod';
import { CONSTANTS } from '../config/constants.js';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { ERROR_CODES } from '../utils/errorCodes.js';
import { registerTimeHandler } from './handlers/time.js';
import { registerRoomHandlers } from './handlers/room.js';
import { registerHostHandlers } from './handlers/host.js';

const renewSchema = z.object({ token: z.string().min(10) });

/**
 * Bootstrap Socket.io v4 server with JWT handshake auth, ban checks,
 * token renewal (`auth:expiring` / `auth:renew`), and session takeover (D13, D16).
 */
export function createSocketServer(
  httpServer,
  {
    authService,
    userRepo,
    roomManager,
    rateLimiter,
    metricsService,
    clock = { now: () => Date.now(), setTimeout, clearTimeout },
    registerRaceHandlers,
    registerPracticeHandlers,
    onRejoinRace,
  }
) {
  const io = new Server(httpServer, {
    cors: {
      origin: env.allowedOrigins,
      credentials: true,
    },
    pingInterval: 10_000,
    pingTimeout: 25_000,
    maxHttpBufferSize: 16 * 1024, // 16 KB hard cap per socket packet
  });

  /** @type {Map<string, import('socket.io').Socket>} userId -> active socket */
  const userSockets = new Map();

  async function authenticateToken(token) {
    if (!token) {
      throw new AppError({
        code: ERROR_CODES.UNAUTHENTICATED,
        httpStatus: 401,
        message: 'Socket auth token required.',
      });
    }
    const decoded = authService.verifyAccessToken(token);
    if (decoded.role !== 'GUEST') {
      const user = await userRepo.findById(decoded.sub);
      if (!user) {
        throw new AppError({ code: ERROR_CODES.UNAUTHENTICATED, httpStatus: 401, message: 'User not found.' });
      }
      if (user.isBanned) {
        throw new AppError({ code: ERROR_CODES.BANNED, httpStatus: 403, message: 'Account banned.' });
      }
      return {
        id: String(user._id),
        role: user.role,
        username: user.username,
        exp: decoded.exp ? decoded.exp * 1000 : null,
      };
    }
    return {
      id: decoded.sub,
      role: 'GUEST',
      username: decoded.username,
      exp: decoded.exp ? decoded.exp * 1000 : null,
    };
  }

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      socket.user = await authenticateToken(token);
      next();
    } catch (err) {
      next(new Error(err.code || ERROR_CODES.UNAUTHENTICATED));
    }
  });

  function scheduleExpiringNotice(socket) {
    if (socket.expiringTimer) {
      clock.clearTimeout(socket.expiringTimer);
      socket.expiringTimer = null;
    }
    if (!socket.user?.exp) return;
    const msUntilWarn = Math.max(1000, socket.user.exp - clock.now() - CONSTANTS.AUTH_EXPIRING_LEAD_MS);
    socket.expiringTimer = clock.setTimeout(() => {
      if (socket.connected) socket.emit('auth:expiring');
    }, Math.min(msUntilWarn, 2_147_483_000));
  }

  io.on('connection', (socket) => {
    // Session takeover (D13): disconnect stale socket for same user without dropping room slot
    const existing = userSockets.get(socket.user.id);
    if (existing && existing.id !== socket.id) {
      existing.disconnect(true);
    }
    userSockets.set(socket.user.id, socket);
    socket.join(`user:${socket.user.id}`);
    scheduleExpiringNotice(socket);
    metricsService?.recordEvent({
      level: 'info',
      channel: 'SOCKET',
      event: 'connect',
      detail: `${socket.user.username} (${socket.user.role})`,
    });

    registerTimeHandler(socket, { clock });
    registerRoomHandlers(socket, { io, roomManager, userSockets, onRejoinRace });
    registerHostHandlers(socket, { io, roomManager, userSockets });
    registerRaceHandlers?.(socket, { io, roomManager, rateLimiter, userSockets, metricsService });
    registerPracticeHandlers?.(socket, { io, roomManager, userSockets });

    socket.on('auth:renew', async (raw, ack) => {
      try {
        const parsed = renewSchema.safeParse(raw || {});
        if (!parsed.success) throw new Error('INVALID_TOKEN');
        socket.user = await authenticateToken(parsed.data.token);
        scheduleExpiringNotice(socket);
        if (typeof ack === 'function') ack({ ok: true, data: { renewed: true } });
      } catch (err) {
        metricsService?.recordEvent({
          level: 'warn',
          channel: 'SOCKET',
          event: 'auth:renew_failed',
          code: err.code || ERROR_CODES.UNAUTHENTICATED,
        });
        if (typeof ack === 'function') {
          ack({ ok: false, error: { code: err.code || ERROR_CODES.UNAUTHENTICATED, message: 'Renew failed.' } });
        }
      }
    });

    socket.on('disconnect', (reason) => {
      metricsService?.recordEvent({
        level: reason === 'client namespace disconnect' ? 'info' : 'warn',
        channel: 'SOCKET',
        event: 'disconnect',
        detail: `${socket.user.username}: ${reason}`,
      });
      if (socket.expiringTimer) {
        clock.clearTimeout(socket.expiringTimer);
        socket.expiringTimer = null;
      }
      rateLimiter?.remove(socket.id);
    });
  });

  function kickBannedUser(userId) {
    const sock = userSockets.get(String(userId));
    if (sock) {
      sock.emit('room:error', { code: ERROR_CODES.BANNED, message: 'Account banned.' });
      sock.disconnect(true);
    }
    roomManager.leaveRoom({ code: roomManager.getUserRoomCode(String(userId)), userId: String(userId) });
  }

  return { io, userSockets, kickBannedUser };
}
