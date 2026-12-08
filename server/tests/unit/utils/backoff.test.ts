import { describe, expect, it } from 'vitest';

import { backoffDelayMs } from '../../../src/utils/backoff.js';

describe('backoffDelayMs', () => {
  it('doubles from 1s and caps at the maximum', () => {
    expect([1, 2, 3, 4, 5, 6].map((attempt) => backoffDelayMs(attempt, 10_000))).toEqual([
      1_000, 2_000, 4_000, 8_000, 10_000, 10_000,
    ]);
  });
});
