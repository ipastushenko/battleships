import { isAppError, type ErrorDetails } from '../errors/app-error.js';
import { ERROR_HTTP_STATUS, ErrorCode } from '../errors/error-codes.js';

import { represent, type Representation } from './representation.js';

export type ErrorBody = Representation<{
  code: ErrorCode;
  message: string;
  details?: ErrorDetails;
}>;

export interface RepresentedError {
  status: number;
  body: ErrorBody;
}

/**
 * Turns any thrown value into a safe public error.
 * Unknown errors become INTERNAL with a generic message; details stay in the logs.
 */
export function representError(error: unknown): RepresentedError {
  if (isAppError(error)) {
    return {
      status: ERROR_HTTP_STATUS[error.code],
      body: represent({
        code: error.code,
        message: error.message,
        ...(error.details ? { details: error.details } : {}),
      }),
    };
  }
  return {
    status: ERROR_HTTP_STATUS.INTERNAL,
    body: represent({ code: ErrorCode.INTERNAL, message: 'Internal server error' }),
  };
}
