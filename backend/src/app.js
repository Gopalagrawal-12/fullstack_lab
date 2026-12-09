import mongoose from 'mongoose';
import express from 'express';
import { env } from './config/env.js';
import { requestIdMiddleware } from './middlewares/requestId.js';
import { applySecurityMiddlewares } from './middlewares/security.js';
import { errorMiddleware } from './middlewares/error.js';
import { AppError } from './utils/AppError.js';
import { ERROR_CODES } from './utils/errorCodes.js';
import { sendOk } from './utils/response.js';

/**
 * Build the configured Express application.
 * Route modules are mounted inside `registerRoutes` (wired by container.js in P2+).
 */
export function createBaseApp({ readinessCheck, mountRoutes } = {}) {
  const app = express();
  app.set('trust proxy', 1);
  app.use(requestIdMiddleware);
  applySecurityMiddlewares(app);

  app.get('/api/v1/health', (_req, res) => {
    return sendOk(res, { status: 'ok', uptime: process.uptime() });
  });

  app.get('/api/v1/ready', (_req, res) => {
    const ready = readinessCheck ? readinessCheck() : mongoose.connection.readyState === 1;
    if (!ready) {
      return res.status(503).json({
        success: false,
        error: { code: ERROR_CODES.NOT_READY, message: 'Database connection is not ready.' },
      });
    }
    return sendOk(res, { status: 'ready' });
  });

  if (mountRoutes) {
    mountRoutes(app);
  }

  app.use((req, _res, next) => {
    next(
      new AppError({
        code: ERROR_CODES.NOT_FOUND,
        httpStatus: 404,
        message: `Route ${req.method} ${req.originalUrl} not found.`,
      })
    );
  });

  app.use(errorMiddleware);
  return app;
}

export function isMongoConnected() {
  return mongoose.connection.readyState === 1;
}

export async function connectMongo(uri = env.MONGO_URI) {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri);
  return mongoose.connection;
}
