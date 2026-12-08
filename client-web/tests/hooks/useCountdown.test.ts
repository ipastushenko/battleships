import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useCountdown } from '@/hooks/useCountdown';

describe('useCountdown', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('counts down locally and restarts from each new server value', () => {
    const first = {};
    const initialProps: { ms: number | null; stamp: unknown } = { ms: 10_000, stamp: first };
    const { result, rerender } = renderHook(({ ms, stamp }) => useCountdown(ms, stamp), {
      initialProps,
    });
    expect(result.current).toBe(10_000);
    act(() => {
      vi.advanceTimersByTime(3_000);
    });
    expect(result.current).toBe(7_000);

    rerender({ ms: 60_000, stamp: {} });
    expect(result.current).toBe(60_000);

    rerender({ ms: null, stamp: {} });
    expect(result.current).toBeNull();
  });

  it('stops at zero', () => {
    const { result } = renderHook(() => useCountdown(500, 'x'));
    act(() => {
      vi.advanceTimersByTime(2_000);
    });
    expect(result.current).toBe(0);
  });
});
