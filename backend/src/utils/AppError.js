import { ERROR_CODES } from './errorCodes.js';

/**
 * Typed operational application error.
 * Caught by the central error middleware and serialized without stack traces.
 */
export class AppError extends Error {
  /**
   * @param {Object} opts
   * @param {string} [opts.code]
   * @param {number} [opts.httpStatus]
   * @param {string} opts.message
   * @param {unknown} [opts.details]
   */
  constructor({ code = ERROR_CODES.UNKNOWN, httpStatus = 500, message, details = undefined }) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.httpStatus = httpStatus;
    this.details = details;
  }
}
