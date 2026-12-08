import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { usePlacement } from '@/hooks/usePlacement';

import { RULES_V1 } from '../fixtures/rules';

describe('usePlacement', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('goes size → form → place, then moves on to the next size', () => {
    const { result } = renderHook(() => usePlacement(RULES_V1, 'g1'));
    expect(result.current.size).toBe(4);
    expect(result.current.shape).toBeNull(); // 4 cells has three forms
    act(() => {
      result.current.selectShape('L4');
    });
    act(() => {
      result.current.flip();
    });
    act(() => {
      result.current.clickCell({ x: 0, y: 0 });
    });
    expect(result.current.ships).toHaveLength(1);
    expect(result.current.ships[0]?.mirrored).toBe(true);
    expect(result.current.size).toBe(3);
  });

  it('selects a placed ship to rotate and remove it, and keeps the draft per game', () => {
    const { result, unmount } = renderHook(() => usePlacement(RULES_V1, 'g2'));
    act(() => {
      result.current.selectSize(1);
    });
    expect(result.current.shape).toBe('I1'); // single form is chosen automatically
    act(() => {
      result.current.clickCell({ x: 5, y: 5 });
    });
    act(() => {
      result.current.clickCell({ x: 5, y: 5 });
    });
    expect(result.current.selected).not.toBeNull();
    unmount();

    const reloaded = renderHook(() => usePlacement(RULES_V1, 'g2')).result;
    expect(reloaded.current.ships).toHaveLength(1);
    act(() => {
      reloaded.current.clickCell({ x: 5, y: 5 });
    });
    act(() => {
      reloaded.current.remove();
    });
    expect(reloaded.current.ships).toHaveLength(0);
  });

  it('fills the board randomly and clears it', () => {
    const { result } = renderHook(() => usePlacement(RULES_V1, 'g3'));
    act(() => {
      result.current.random();
    });
    expect(result.current.complete).toBe(true);
    act(() => {
      result.current.clear();
    });
    expect(result.current.ships).toHaveLength(0);
    expect(result.current.size).toBe(4);
  });
});
