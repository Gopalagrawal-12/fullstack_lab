import http from 'node:http';
import mongoose from 'mongoose';
import { env } from './config/env.js';
import { logger } from './utils/logger.js';
import { connectMongo, createBaseApp } from './app.js';
import { createContainer } from './container.js';

async function bootstrap() {
  let memoryServer = null;
  let mongoUri = env.MONGO_URI;

  if (env.USE_MEMORY_DB) {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    mongoUri = memoryServer.getUri();
    logger.info({ mongoUri }, 'Started mongodb-memory-server for local dev');
  }

  await connectMongo(mongoUri);
  logger.info('Connected to MongoDB');

  const container = createContainer();
  const app = createBaseApp({ mountRoutes: container.mountRoutes });
  const server = http.createServer(app);
  const socketCtx = container.attachRealtime(server);

  server.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, 'TypeRace backend listening');
  });

  let shuttingDown = false;
  async function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'Graceful shutdown initiated');
    socketCtx.io.emit('server:shutdown');
    container.realtime.roomManager.clearAllRooms();
    socketCtx.io.close();
    server.close(async () => {
      await mongoose.disconnect();
      if (memoryServer) await memoryServer.stop();
      logger.info('Shutdown complete');
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

if (process.env.NODE_ENV !== 'test') {
  bootstrap().catch((err) => {
    logger.error({ err }, 'Fatal boot failure');
    process.exit(1);
  });
}
