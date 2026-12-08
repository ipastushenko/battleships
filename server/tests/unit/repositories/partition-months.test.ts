import { describe, expect, it } from 'vitest';

import { addMonths, partitionName } from '../../../src/repositories/partition.repository.js';

describe('partition month helpers', () => {
  it('adds months across year boundaries', () => {
    expect(addMonths({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(addMonths({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 });
    expect(addMonths({ year: 2026, month: 11 }, 3)).toEqual({ year: 2027, month: 2 });
  });

  it('names partitions by table and month', () => {
    expect(partitionName('moves', { year: 2027, month: 3 })).toBe('moves_p2027_03');
  });
});
