import { describe, expect, it } from 'vitest';

import { AppError } from '../../../src/errors/app-error.js';
import { ErrorCode } from '../../../src/errors/error-codes.js';
import { representError } from '../../../src/representers/error.representer.js';

describe('representError', () => {
  it('passes expected errors through with their status and safe details', () => {
    const result = representError(
      new AppError(ErrorCode.RATE_LIMITED, 'Too many games', { retryAfterSec: 42 }),
    );
    expect(result.status).toBe(429);
    expect(result.body).toEqual({
      code: 'RATE_LIMITED',
      message: 'Too many games',
      details: { retryAfterSec: 42 },
    });
  });

  it('hides unknown errors behind INTERNAL', () => {
    const result = representError(new Error('relation "players" does not exist'));
    expect(result.status).toBe(500);
    expect(result.body).toEqual({ code: 'INTERNAL', message: 'Internal server error' });
  });
});
