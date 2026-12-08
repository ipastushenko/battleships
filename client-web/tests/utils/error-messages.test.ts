import { describe, expect, it } from 'vitest';

import { ApiError } from '@/errors/api-error';
import { errorMessage } from '@/utils/error-messages';

describe('errorMessage', () => {
  it('explains rate limits with the wait time', () => {
    const error = new ApiError({
      code: 'RATE_LIMITED',
      message: 'x',
      details: { retryAfterSec: 42 },
    });
    expect(errorMessage(error)).toBe('Too many attempts, try again in 42 s.');
  });

  it('translates known codes and hides unknown errors', () => {
    expect(errorMessage(new ApiError({ code: 'GAME_FULL', message: 'x' }))).toMatch(/two players/u);
    expect(errorMessage(new Error('boom'))).toBe('Something went wrong. Please try again.');
  });
});
