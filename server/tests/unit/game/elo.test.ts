import { describe, expect, it } from 'vitest';

import {
  expectedScore,
  kFactor,
  RATING_FLOOR,
  ratingsAfterWin,
  START_RATING,
} from '../../../src/game/rating/elo.js';

describe('elo', () => {
  it('gives equal players an even chance', () => {
    expect(expectedScore(1500, 1500)).toBeCloseTo(0.5);
    expect(expectedScore(1400, 1000)).toBeCloseTo(0.909, 3);
  });

  it('moves new players by 20 (K = 40) and established ones by 10 (K = 20)', () => {
    const fresh = { rating: START_RATING, games: 0 };
    expect(ratingsAfterWin(fresh, fresh)).toEqual({ winner: 1020, loser: 980 });
    const settled = { rating: START_RATING, games: 30 };
    expect(ratingsAfterWin(settled, settled)).toEqual({ winner: 1010, loser: 990 });
  });

  it('switches K after 30 games, so the two players can move differently', () => {
    expect(kFactor(29)).toBe(40);
    expect(kFactor(30)).toBe(20);
    const result = ratingsAfterWin({ rating: 1000, games: 0 }, { rating: 1000, games: 100 });
    expect(result).toEqual({ winner: 1020, loser: 990 });
  });

  it('rewards an upset more than a favourite’s win', () => {
    const favourite = { rating: 1400, games: 50 };
    const underdog = { rating: 1000, games: 50 };
    const expected = ratingsAfterWin(favourite, underdog);
    const upset = ratingsAfterWin(underdog, favourite);
    expect(expected.winner - favourite.rating).toBe(2);
    expect(upset.winner - underdog.rating).toBe(18);
  });

  it('never goes below the floor', () => {
    const result = ratingsAfterWin({ rating: 2000, games: 0 }, { rating: RATING_FLOOR, games: 0 });
    expect(result.loser).toBe(RATING_FLOOR);
  });
});
