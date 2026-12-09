import { AppError } from '../utils/AppError.js';
import { ERROR_CODES } from '../utils/errorCodes.js';

/**
 * Authenticate bearer token and verify user is not banned.
 */
export function createAuthMiddleware({ authService, userRepo }) {
  async function verifyRequest(req) {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) {
      throw new AppError({
        code: ERROR_CODES.UNAUTHENTICATED,
        httpStatus: 401,
        message: 'Authorization bearer token required.',
      });
    }
    const token = header.slice(7).trim();
    const decoded = authService.verifyAccessToken(token);
    if (decoded.role !== 'GUEST') {
      const user = await userRepo.findById(decoded.sub);
      if (!user) {
        throw new AppError({
          code: ERROR_CODES.UNAUTHENTICATED,
          httpStatus: 401,
          message: 'Account not found.',
        });
      }
      if (user.isBanned) {
        throw new AppError({
          code: ERROR_CODES.BANNED,
          httpStatus: 403,
          message: 'Account banned.',
        });
      }
      return { id: String(user._id), role: user.role, username: user.username, isGuest: false };
    }
    return { id: decoded.sub, role: 'GUEST', username: decoded.username, isGuest: true };
  }

  return {
    requireAuth: async (req, _res, next) => {
      try {
        req.user = await verifyRequest(req);
        next();
      } catch (err) {
        next(err);
      }
    },

    optionalAuth: async (req, _res, next) => {
      const header = req.headers.authorization || '';
      if (!header.startsWith('Bearer ')) {
        req.user = null;
        return next();
      }
      try {
        req.user = await verifyRequest(req);
        return next();
      } catch {
        req.user = null;
        return next();
      }
    },
  };
}
