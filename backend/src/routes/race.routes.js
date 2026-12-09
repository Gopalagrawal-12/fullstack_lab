import express from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireRole } from '../middlewares/requireRole.js';

export function createRaceRouter({ raceController, authMiddleware }) {
  const router = express.Router();

  router.get('/:id', authMiddleware.optionalAuth, asyncHandler(raceController.getById));
  router.get(
    '/:id/replay/:userId',
    authMiddleware.requireAuth,
    requireRole(['RACER', 'ADMIN']),
    asyncHandler(raceController.getReplay)
  );

  return router;
}
