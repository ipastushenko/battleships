import { useEffect, useState } from 'react';

const TICK_MS = 250;

/**
 * Counts `msLeft` down locally. Every new `stamp` (e.g. a new game state from the server)
 * restarts from the server's value, so the countdown never drifts far.
 */
export function useCountdown(msLeft: number | null, stamp: unknown): number | null {
  const [tick, setTick] = useState<{ stamp: unknown; left: number } | null>(null);

  useEffect(() => {
    if (msLeft === null) return;
    const endAt = Date.now() + msLeft;
    const timer = setInterval(() => {
      setTick({ stamp, left: Math.max(0, endAt - Date.now()) });
    }, TICK_MS);
    return () => {
      clearInterval(timer);
    };
  }, [msLeft, stamp]);

  if (msLeft === null) return null;
  return tick !== null && tick.stamp === stamp ? tick.left : msLeft;
}
