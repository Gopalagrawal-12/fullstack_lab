import express from 'express';
import { z } from 'zod';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validate } from '../middlewares/validate.js';
import { requireRole } from '../middlewares/requireRole.js';

const settingsBody = z.object({
  theme: z.enum(['night', 'papaya', 'paper', 'contrast']).optional(),
  fontSize: z.enum(['S', 'M', 'L', 'XL']).optional(),
  sound: z.boolean().optional(),
  soundEnabled: z.boolean().optional(),
  trackView: z.enum(['3d', '2d']).optional(),
  carModel: z.enum(['formula', 'gt3', 'hypercar', 'interceptor']).optional(),
  trackScene: z.enum(['suzuka', 'monaco', 'cyber', 'alpine']).optional(),
  cameraMotion: z.boolean().optional(),
  paceNotes: z.boolean().optional(),
  calmMode: z.boolean().optional(),
});

const usernameParams = z.object({
  username: z.string().trim().min(1).max(32),
});

export function createUserRouter({ userController, authMiddleware }) {
  const router = express.Router();

  router.get(
    '/me/weak-keys',
    authMiddleware.requireAuth,
    requireRole(['RACER']),
    asyncHandler(userController.getWeakKeys)
  );
  router.get(
    '/me/personal-bests',
    authMiddleware.requireAuth,
    requireRole(['RACER']),
    asyncHandler(userController.getPersonalBests)
  );
  router.patch(
    '/me/settings',
    authMiddleware.requireAuth,
    requireRole(['RACER', 'ADMIN']),
    validate({ body: settingsBody }),
    asyncHandler(userController.updateSettings)
  );
  router.get(
    '/:username/stats',
    validate({ params: usernameParams }),
    asyncHandler(userController.getStats)
  );
  router.get(
    '/:username/races',
    validate({ params: usernameParams }),
    asyncHandler(userController.getRaces)
  );

  return router;
}
