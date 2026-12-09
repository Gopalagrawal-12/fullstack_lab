/**
 * Typed API error representing standardized backend error payloads:
 * { error: { code, message, details } }
 */
export class ApiError extends Error {
  /**
   * @param {Object} opts
   * @param {string} opts.code
   * @param {string} opts.message
   * @param {number} opts.status
   * @param {Record<string, string> | Array<{ field: string, message: string }> | null} [opts.details]
   * @param {number | null} [opts.retryAfter]
   */
  constructor({ code = 'UNKNOWN', message = 'Request failed', status = 500, details = null, retryAfter = null }) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
    this.retryAfter = retryAfter;
  }
}

/**
 * Convert backend VALIDATION_ERROR details (array or map) into a flat { field: message } object.
 * @param {unknown} details
 * @returns {Record<string, string>}
 */
export function extractFieldErrors(details) {
  if (!details) return {};
  if (Array.isArray(details)) {
    /** @type {Record<string, string>} */
    const map = {};
    for (const item of details) {
      if (item && typeof item === 'object' && item.field && item.message) {
        map[String(item.field)] = String(item.message);
      }
    }
    return map;
  }
  if (typeof details === 'object') {
    /** @type {Record<string, string>} */
    const map = {};
    for (const [k, v] of Object.entries(details)) {
      if (typeof v === 'string') map[k] = v;
      else if (Array.isArray(v) && v.length > 0) map[k] = String(v[0]);
    }
    return map;
  }
  return {};
}
