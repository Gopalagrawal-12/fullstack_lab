import { AppError } from '../utils/AppError.js';
import { ERROR_CODES } from '../utils/errorCodes.js';

/**
 * Enforce allowed roles on REST routes.
 * Guests hitting RACER-only routes receive 403 GUEST_NOT_ALLOWED (D14).
 * @param {Array<'RACER' | 'ADMIN' | 'GUEST'>} allowed
 */
export function requireRole(allowed) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(
        new AppError({
          code: ERROR_CODES.UNAUTHENTICATED,
          httpStatus: 401,
          message: 'Authentication required.',
        })
      );
    }
    if (!allowed.includes(req.user.role)) {
      if (req.user.role === 'GUEST') {
        return next(
          new AppError({
            code: ERROR_CODES.GUEST_NOT_ALLOWED,
            httpStatus: 403,
            message: 'Guests cannot access this endpoint.',
          })
        );
      }
      return next(
        new AppError({
          code: ERROR_CODES.FORBIDDEN,
          httpStatus: 403,
          message: 'Insufficient role clearance.',
        })
      );
    }
    return next();
  };
}
