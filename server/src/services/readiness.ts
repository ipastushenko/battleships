import { AppError } from '../errors/app-error.js';
import { ErrorCode } from '../errors/error-codes.js';

/** Tells services whether their dependencies (the database) are available. */
export interface ReadinessGuard {
  isReady: () => boolean;
  /** Throws SERVER_NOT_READY while dependencies are unavailable. */
  assertReady: () => void;
}

export function createReadinessGuard(isReady: () => boolean): ReadinessGuard {
  return {
    isReady,
    assertReady: () => {
      if (!isReady()) {
        throw new AppError(ErrorCode.SERVER_NOT_READY, 'Server is starting, try again shortly');
      }
    },
  };
}
