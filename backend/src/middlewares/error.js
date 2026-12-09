import { ZodError } from 'zod';
import { AppError } from '../utils/AppError.js';
import { ERROR_CODES } from '../utils/errorCodes.js';
import { formatZodDetails } from './validate.js';
import { logger } from '../utils/logger.js';

/**
 * Central Express error handler.
 * Never leaks stack traces or raw driver errors to clients.
 */
export function errorMiddleware(err, req, res, _next) {
  let appErr = err;

  if (err instanceof ZodError) {
    appErr = new AppError({
      code: ERROR_CODES.VALIDATION_ERROR,
      httpStatus: 400,
      message: 'Validation failed.',
      details: formatZodDetails(err),
    });
  } else if (err?.code === 11000) {
    appErr = new AppError({
      code: ERROR_CODES.CONFLICT,
      httpStatus: 409,
      message: 'Record already exists.',
    });
  } else if (err?.type === 'entity.parse.failed') {
    appErr = new AppError({
      code: ERROR_CODES.VALIDATION_ERROR,
      httpStatus: 400,
      message: 'Malformed JSON payload.',
    });
  } else if (!(err instanceof AppError)) {
    (req.log || logger).error({ err, path: req.originalUrl }, 'Unhandled server error');
    appErr = new AppError({
      code: ERROR_CODES.UNKNOWN,
      httpStatus: 500,
      message: 'Internal server fault.',
    });
  }

  const status = appErr.httpStatus || 500;
  req.metricsService?.recordEvent({
    level: status >= 500 ? 'error' : 'warn',
    channel: 'HTTP',
    event: `${req.method} ${req.originalUrl}`,
    status,
    code: appErr.code,
    detail: appErr.message,
  });

  const payload = {
    success: false,
    error: {
      code: appErr.code,
      message: appErr.message,
      ...(appErr.details !== undefined ? { details: appErr.details } : {}),
    },
  };

  return res.status(status).json(payload);
}
