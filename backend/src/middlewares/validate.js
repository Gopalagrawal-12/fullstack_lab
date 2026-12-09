import { ZodError } from 'zod';
import { AppError } from '../utils/AppError.js';
import { ERROR_CODES } from '../utils/errorCodes.js';

/**
 * Format Zod validation errors into a field-keyed dictionary for client forms.
 * @param {ZodError} err
 */
export function formatZodDetails(err) {
  /** @type {Record<string, string>} */
  const details = {};
  for (const issue of err.issues) {
    const field = issue.path.join('.') || 'body';
    if (!details[field]) details[field] = issue.message;
  }
  return details;
}

/**
 * Validate req.body, req.query, and/or req.params with Zod schemas (unknown fields stripped).
 * @param {{ body?: import('zod').ZodTypeAny, query?: import('zod').ZodTypeAny, params?: import('zod').ZodTypeAny }} schemas
 */
export function validate(schemas) {
  return (req, _res, next) => {
    try {
      if (schemas.params) req.params = schemas.params.parse(req.params);
      if (schemas.query) req.query = schemas.query.parse(req.query);
      if (schemas.body) req.body = schemas.body.parse(req.body);
      next();
    } catch (err) {
      if (err instanceof ZodError) {
        next(
          new AppError({
            code: ERROR_CODES.VALIDATION_ERROR,
            httpStatus: 400,
            message: 'Validation failed.',
            details: formatZodDetails(err),
          })
        );
      } else {
        next(err);
      }
    }
  };
}
