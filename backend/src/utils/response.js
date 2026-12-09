import { ERROR_CODES } from './errorCodes.js';
import { AppError } from './AppError.js';

export function sendOk(res, data, message, status = 200) {
  const body = { success: true, data };
  if (message) body.message = message;
  return res.status(status).json(body);
}

export function sendPaginated(res, { items, page, limit, total }) {
  const totalPages = Math.max(1, Math.ceil(total / Math.max(1, limit)));
  return sendOk(res, { items, page, limit, total, totalPages });
}

/**
 * Parse and bound pagination + whitelisted sort parameters from req.query.
 * Max limit is capped at 100 to prevent unbounded MongoDB scans.
 *
 * @param {Record<string, unknown>} query
 * @param {string[]} [allowedSortFields]
 * @param {string} [defaultSort]
 */
export function parsePagination(query = {}, allowedSortFields = ['createdAt'], defaultSort = 'createdAt') {
  const page = Math.max(1, Number.parseInt(String(query.page || '1'), 10) || 1);
  const rawLimit = Number.parseInt(String(query.limit || '20'), 10) || 20;
  const limit = Math.min(100, Math.max(1, rawLimit));
  const skip = (page - 1) * limit;

  const requestedSort = String(query.sort || defaultSort);
  if (query.sort && !allowedSortFields.includes(requestedSort)) {
    throw new AppError({
      code: ERROR_CODES.VALIDATION_ERROR,
      httpStatus: 400,
      message: `Sort field '${requestedSort}' is not allowed.`,
      details: { sort: `Allowed fields: ${allowedSortFields.join(', ')}` },
    });
  }

  const order = String(query.order || 'desc').toLowerCase() === 'asc' ? 1 : -1;
  return { page, limit, skip, sortField: requestedSort, sortOrder: order };
}
