import { z } from 'zod';

import { AppError } from '../errors/app-error.js';
import { ErrorCode } from '../errors/error-codes.js';

/** Parses untrusted input with a schema; throws VALIDATION_FAILED with a readable message. */
export function validate<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new AppError(ErrorCode.VALIDATION_FAILED, z.prettifyError(result.error));
  }
  return result.data;
}
