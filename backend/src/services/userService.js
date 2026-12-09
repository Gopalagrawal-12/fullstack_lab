import { CONSTANTS } from '../config/constants.js';
import { sanitizeUser } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { ERROR_CODES } from '../utils/errorCodes.js';

export function createUserService({ userRepo, resultRepo, keyStatRepo, pbRepo }) {
  return {
    async updateSettings(userId, patch) {
      const updated = await userRepo.updateSettings(userId, patch);
      if (!updated) {
        throw new AppError({
          code: ERROR_CODES.NOT_FOUND,
          httpStatus: 404,
          message: 'User not found.',
        });
      }
      return sanitizeUser(updated).settings;
    },

    async getStatsByUsername(username) {
      const user = await userRepo.findByUsername(username);
      if (!user) {
        throw new AppError({
          code: ERROR_CODES.NOT_FOUND,
          httpStatus: 404,
          message: 'User not found.',
        });
      }
      if (user.isBanned) {
        return { username: user.username, banned: true };
      }

      const clean = sanitizeUser(user);
      const trend = resultRepo ? await resultRepo.getTrendByUser(user._id, 30) : [];
      const modeBreakdown = resultRepo ? await resultRepo.getModeBreakdownByUser(user._id) : [];

      return {
        ...clean,
        banned: false,
        trend,
        modeBreakdown,
      };
    },

    async getRacesByUsername(username, pagination) {
      const user = await userRepo.findByUsername(username);
      if (!user) {
        throw new AppError({
          code: ERROR_CODES.NOT_FOUND,
          httpStatus: 404,
          message: 'User not found.',
        });
      }
      if (!resultRepo) return { items: [], total: 0 };
      return resultRepo.listByUser(user._id, pagination);
    },

    async getWeakKeys(userId) {
      if (!keyStatRepo) return { keyStats: {} };
      const raw = await keyStatRepo.getMapForUser(userId);
      const filtered = {};
      for (const [k, stat] of Object.entries(raw)) {
        if ((stat.presses || 0) >= CONSTANTS.MIN_WEAK_KEY_PRESSES) {
          filtered[k] = stat;
        }
      }
      return { keyStats: filtered, minPressThreshold: CONSTANTS.MIN_WEAK_KEY_PRESSES };
    },

    async getPersonalBests(userId) {
      if (!pbRepo) return { items: [] };
      return { items: await pbRepo.listByUser(userId) };
    },
  };
}
