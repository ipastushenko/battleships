/** Pairing rules of the ranked queue. Pure functions, no I/O. */

export const BASE_WINDOW = 100;
export const WINDOW_STEP = 50;
export const WINDOW_STEP_SEC = 10;
/** After this wait, anyone is an acceptable opponent. */
export const UNBOUNDED_AFTER_SEC = 60;

export interface QueueEntry {
  playerUid: string;
  rating: number;
  joinedAt: Date;
}

/** Accepted rating difference after waiting `waitedSec`; null means "any". */
export function ratingWindow(waitedSec: number): number | null {
  if (waitedSec >= UNBOUNDED_AFTER_SEC) return null;
  return BASE_WINDOW + WINDOW_STEP * Math.floor(Math.max(0, waitedSec) / WINDOW_STEP_SEC);
}

export function waitedSec(entry: QueueEntry, now: Date): number {
  return Math.max(0, Math.floor((now.getTime() - entry.joinedAt.getTime()) / 1000));
}

/** Two players may meet if the rating gap fits the window of either (the longer waiter widens it). */
function acceptable(a: QueueEntry, b: QueueEntry, now: Date): boolean {
  const windows = [ratingWindow(waitedSec(a, now)), ratingWindow(waitedSec(b, now))];
  if (windows.includes(null)) return true;
  const widest = Math.max(...windows.map((w) => w ?? 0));
  return Math.abs(a.rating - b.rating) <= widest;
}

/**
 * Pairs the queue: the longest waiter first, each with the closest-rated acceptable
 * opponent (ties: who waited longer). Unpaired players stay queued.
 */
export function pairQueue(queue: readonly QueueEntry[], now: Date): [QueueEntry, QueueEntry][] {
  const waiting = [...queue].sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime());
  const taken = new Set<string>();
  const pairs: [QueueEntry, QueueEntry][] = [];
  for (const entry of waiting) {
    if (taken.has(entry.playerUid)) continue;
    let best: QueueEntry | null = null;
    for (const other of waiting) {
      if (other.playerUid === entry.playerUid || taken.has(other.playerUid)) continue;
      if (!acceptable(entry, other, now)) continue;
      if (!best || Math.abs(other.rating - entry.rating) < Math.abs(best.rating - entry.rating)) {
        best = other;
      }
    }
    if (best) {
      taken.add(entry.playerUid);
      taken.add(best.playerUid);
      pairs.push([entry, best]);
    }
  }
  return pairs;
}
