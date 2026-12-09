import express from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireRole } from '../middlewares/requireRole.js';

export function createLeaderboardRouter({ leaderboardController, authMiddleware }) {
  const router = express.Router();
  router.get('/', asyncHandler(leaderboardController.list));
  router.get(
    '/me',
    authMiddleware.requireAuth,
    requireRole(['RACER']),
    asyncHandler(leaderboardController.me)
  );
  return router;
}

export function createHomeRouter({ leaderboardController }) {
  const router = express.Router();
  router.get('/summary', asyncHandler(leaderboardController.homeSummary));
  return router;
}
