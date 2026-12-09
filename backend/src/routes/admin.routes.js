import express from 'express';
import { z } from 'zod';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validate } from '../middlewares/validate.js';
import { requireRole } from '../middlewares/requireRole.js';

const createTextBody = z.object({
  mode: z.string().trim(),
  title: z.string().trim().max(80).optional(),
  source: z.string().trim().max(80).optional(),
  body: z.string().min(1).max(600),
  status: z.enum(['PENDING', 'ACTIVE', 'DISABLED']).optional(),
});

const updateTextBody = z.object({
  mode: z.string().trim().optional(),
  title: z.string().trim().max(80).optional(),
  source: z.string().trim().max(80).optional(),
  body: z.string().min(1).max(600).optional(),
  status: z.enum(['PENDING', 'ACTIVE', 'DISABLED', 'APPROVED']).optional(),
});

const resolveFlagBody = z.object({
  action: z.enum(['CONFIRM', 'DISMISS']).optional(),
  status: z.enum(['CONFIRMED', 'DISMISSED']).optional(),
  ban: z.boolean().optional(),
  banUser: z.boolean().optional(),
  note: z.string().trim().max(300).optional(),
});

const updateUserBody = z.object({
  isBanned: z.boolean().optional(),
  banned: z.boolean().optional(),
  role: z.enum(['RACER', 'ADMIN']).optional(),
  reason: z.string().trim().max(200).optional(),
});

export function createAdminRouter({ adminController, authMiddleware }) {
  const router = express.Router();
  router.use(authMiddleware.requireAuth, requireRole(['ADMIN']));

  router.get('/texts', asyncHandler(adminController.listTexts));
  router.post('/texts', validate({ body: createTextBody }), asyncHandler(adminController.createText));
  router.patch('/texts/:id', validate({ body: updateTextBody }), asyncHandler(adminController.updateText));

  router.get('/flags', asyncHandler(adminController.listFlags));
  router.get('/flags/:id', asyncHandler(adminController.getFlag));
  router.patch('/flags/:id', validate({ body: resolveFlagBody }), asyncHandler(adminController.resolveFlag));

  router.get('/users', asyncHandler(adminController.listUsers));
  router.patch('/users/:id', validate({ body: updateUserBody }), asyncHandler(adminController.updateUser));

  router.get('/rooms', asyncHandler(adminController.getRooms));
  router.get('/metrics', asyncHandler(adminController.getMetrics));

  return router;
}
