import type { ErrorCode } from './error-codes.js';

/** Public, safe details attached to an error (e.g. retryAfterSec). Never put secrets here. */
export type ErrorDetails = Readonly<Record<string, string | number | boolean>>;

/**
 * An expected, client-facing error. Anything that is not an AppError is treated as
 * an internal error and hidden from clients.
 */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly details: ErrorDetails | undefined;

  constructor(code: ErrorCode, message: string, details?: ErrorDetails) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.details = details;
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}
