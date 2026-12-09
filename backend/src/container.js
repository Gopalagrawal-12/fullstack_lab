import { createUserRepository } from './repositories/userRepo.js';
import { createTokenRepository } from './repositories/tokenRepo.js';
import { createTextRepository } from './repositories/textRepo.js';
import { createRoomRepository } from './repositories/roomRepo.js';
import { createRaceRepository } from './repositories/raceRepo.js';
import { createResultRepository } from './repositories/resultRepo.js';
import { createKeystrokeRepository } from './repositories/keystrokeRepo.js';
import {
  createFlagRepository,
  createKeyStatRepository,
  createPersonalBestRepository,
} from './repositories/statsAndFlagsRepo.js';

import { createAuthService } from './services/authService.js';
import { createUserService } from './services/userService.js';
import { createTextService } from './services/textService.js';
import { createGhostService } from './services/ghostService.js';
import { createMetricsService } from './services/metricsService.js';
import { createResultService } from './services/resultService.js';
import { createRaceReadService } from './services/raceReadService.js';
import { createLeaderboardService } from './services/leaderboardService.js';
import { createAdminService } from './services/adminService.js';

import { createAuthMiddleware } from './middlewares/auth.js';
import { createAuthController } from './controllers/authController.js';
import { createUserController } from './controllers/userController.js';
import { createTextController } from './controllers/textController.js';
import { createRoomController } from './controllers/roomController.js';
import { createRaceController } from './controllers/raceController.js';
import { createLeaderboardController } from './controllers/leaderboardController.js';
import { createAdminController } from './controllers/adminController.js';

import { createAuthRouter } from './routes/auth.routes.js';
import { createUserRouter } from './routes/user.routes.js';
import { createTextRouter } from './routes/text.routes.js';
import { createRoomRouter } from './routes/room.routes.js';
import { createRaceRouter } from './routes/race.routes.js';
import { createHomeRouter, createLeaderboardRouter } from './routes/leaderboard.routes.js';
import { createAdminRouter } from './routes/admin.routes.js';

import { createRoomStoreMemory } from './realtime/roomStore.memory.js';
import { createSocketRateLimiter } from './realtime/rateLimiter.js';
import { createRoomManager, serializeRoomState } from './realtime/roomManager.js';
import { createRaceRunner } from './realtime/raceRunner.js';
import { createSocketServer } from './realtime/socket.js';
import { registerRaceHandlers } from './realtime/handlers/race.js';
import { registerPracticeHandlers } from './realtime/handlers/practice.js';

/**
 * Composition root wiring repositories -> services -> controllers -> routers -> realtime.
 */
export function createContainer({ clock } = {}) {
  const userRepo = createUserRepository();
  const tokenRepo = createTokenRepository();
  const textRepo = createTextRepository();
  const roomRepo = createRoomRepository();
  const raceRepo = createRaceRepository();
  const resultRepo = createResultRepository();
  const keystrokeRepo = createKeystrokeRepository();
  const pbRepo = createPersonalBestRepository();
  const keyStatRepo = createKeyStatRepository();
  const flagRepo = createFlagRepository();

  const roomStore = createRoomStoreMemory();
  const rateLimiter = createSocketRateLimiter();
  const metricsService = createMetricsService();

  let socketCtx = null;
  let raceRunner = null;
  let resultService = null;

  const authService = createAuthService({
    userRepo,
    tokenRepo,
    onClaimAttach: async (claimInfo) => resultService?.attachClaimedGuestResult(claimInfo),
  });

  const leaderboardService = createLeaderboardService({ nowFn: clock?.now });

  resultService = createResultService({
    raceRepo,
    resultRepo,
    keystrokeRepo,
    pbRepo,
    keyStatRepo,
    flagRepo,
    textRepo,
    userRepo,
    authService,
    onLeaderboardInvalidate: () => leaderboardService.invalidate(),
  });

  const ghostService = createGhostService({ pbRepo, keystrokeRepo });
  const userService = createUserService({ userRepo, resultRepo, keyStatRepo, pbRepo });
  const textService = createTextService({ textRepo });
  const raceReadService = createRaceReadService({ raceRepo, keystrokeRepo });

  const roomManager = createRoomManager({
    roomStore,
    roomRepo,
    clock,
    onEmitRoomState: (room) => {
      if (socketCtx?.io && room) {
        socketCtx.io.to(`room:${room.code}`).emit('room:state', serializeRoomState(room));
      }
    },
    onStartCountdown: (room, opts) => raceRunner?.startCountdown(room, opts),
    onRacerDisconnectGraceExpired: (room, userId) => raceRunner?.handleGraceExpired(room, userId),
  });

  raceRunner = createRaceRunner({
    roomManager,
    textRepo,
    ghostService,
    resultService,
    metricsService,
    getSocketCtx: () => socketCtx,
    clock,
  });

  const authMiddleware = createAuthMiddleware({ authService, userRepo });
  const adminService = createAdminService({
    userRepo,
    tokenRepo,
    textService,
    flagRepo,
    raceRepo,
    resultRepo,
    keystrokeRepo,
    pbRepo,
    keyStatRepo,
    roomManager,
    metricsService,
    getSocketCtx: () => socketCtx,
    onLeaderboardInvalidate: () => leaderboardService.invalidate(),
  });

  const authController = createAuthController({ authService });
  const userController = createUserController({ userService });
  const textController = createTextController({ textService });
  const roomController = createRoomController({ roomManager });
  const raceController = createRaceController({ raceReadService });
  const leaderboardController = createLeaderboardController({ leaderboardService, roomManager });
  const adminController = createAdminController({ adminService });

  const authRouter = createAuthRouter({ authController, authMiddleware });
  const userRouter = createUserRouter({ userController, authMiddleware });
  const textRouter = createTextRouter({ textController, authMiddleware });
  const roomRouter = createRoomRouter({ roomController, authMiddleware });
  const raceRouter = createRaceRouter({ raceController, authMiddleware });
  const leaderboardRouter = createLeaderboardRouter({ leaderboardController, authMiddleware });
  const homeRouter = createHomeRouter({ leaderboardController });
  const adminRouter = createAdminRouter({ adminController, authMiddleware });

  function mountRoutes(app) {
    app.use((req, _res, next) => {
      req.metricsService = metricsService;
      next();
    });
    app.use('/api/v1/auth', authRouter);
    app.use('/api/v1/users', userRouter);
    app.use('/api/v1/texts', textRouter);
    app.use('/api/v1/rooms', roomRouter);
    app.use('/api/v1/races', raceRouter);
    app.use('/api/v1/leaderboard', leaderboardRouter);
    app.use('/api/v1/home', homeRouter);
    app.use('/api/v1/admin', adminRouter);
  }

  function attachRealtime(httpServer) {
    socketCtx = createSocketServer(httpServer, {
      authService,
      userRepo,
      roomManager,
      rateLimiter,
      metricsService,
      clock,
      registerRaceHandlers: (socket, ctx) =>
        registerRaceHandlers(socket, { ...ctx, raceRunner }),
      registerPracticeHandlers: (socket, ctx) =>
        registerPracticeHandlers(socket, { ...ctx, raceRunner }),
      onRejoinRace: (socket, room, isSpectator) => {
        if (!room.race) return;
        if (isSpectator) {
          socket.emit('race:track', {
            raceId: room.race.raceId,
            trackProfile: room.race.trackProfile,
            startAt: room.race.startAt,
          });
        } else if (room.status === 'RUNNING') {
          socket.emit('race:start', {
            raceId: room.race.raceId,
            text: room.race.text,
            mode: room.race.mode,
            stopOnError: room.race.stopOnError,
            startAt: room.race.startAt,
            trackProfile: room.race.trackProfile,
          });
        }
      },
    });
    return socketCtx;
  }

  return {
    repos: {
      userRepo,
      tokenRepo,
      textRepo,
      roomRepo,
      raceRepo,
      resultRepo,
      keystrokeRepo,
      pbRepo,
      keyStatRepo,
      flagRepo,
    },
    services: {
      authService,
      userService,
      textService,
      ghostService,
      metricsService,
      resultService,
      raceReadService,
      leaderboardService,
      adminService,
    },
    realtime: {
      roomStore,
      roomManager,
      raceRunner,
      rateLimiter,
      getSocketCtx: () => socketCtx,
    },
    middlewares: { authMiddleware },
    mountRoutes,
    attachRealtime,
  };
}
