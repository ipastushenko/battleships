import { describe, expect, it } from 'vitest';

import { pairQueue, ratingWindow, type QueueEntry } from '../../../src/game/rating/matchmaking.js';

const NOW = new Date('2026-12-08T12:00:00Z');
function entry(playerUid: string, rating: number, waitedSec: number): QueueEntry {
  return { playerUid, rating, joinedAt: new Date(NOW.getTime() - waitedSec * 1000) };
}
const uids = (pairs: [QueueEntry, QueueEntry][]) =>
  pairs.map(([a, b]) => [a.playerUid, b.playerUid]);

describe('ratingWindow', () => {
  it('starts at 100, widens by 50 every 10 s and opens fully after 60 s', () => {
    expect(ratingWindow(0)).toBe(100);
    expect(ratingWindow(9)).toBe(100);
    expect(ratingWindow(10)).toBe(150);
    expect(ratingWindow(59)).toBe(350);
    expect(ratingWindow(60)).toBeNull();
  });
});

describe('pairQueue', () => {
  it('pairs close ratings at once', () => {
    expect(uids(pairQueue([entry('a', 1000, 0), entry('b', 1050, 0)], NOW))).toEqual([['a', 'b']]);
  });

  it('keeps far ratings apart until the window is wide enough', () => {
    const queue = (waited: number) => [entry('a', 1000, waited), entry('b', 1600, 0)];
    expect(pairQueue(queue(30), NOW)).toEqual([]);
    expect(uids(pairQueue(queue(60), NOW))).toEqual([['a', 'b']]);
  });

  it('gives the longest waiter the closest acceptable opponent', () => {
    const queue = [entry('old', 1000, 20), entry('far', 1180, 0), entry('near', 1030, 0)];
    expect(uids(pairQueue(queue, NOW))).toEqual([['old', 'near']]);
  });

  it('never pairs a player alone, and leaves an odd one out', () => {
    expect(pairQueue([entry('a', 1000, 100)], NOW)).toEqual([]);
    const three = [entry('a', 1000, 5), entry('b', 1000, 4), entry('c', 1000, 3)];
    expect(uids(pairQueue(three, NOW))).toEqual([['a', 'b']]);
  });
});
