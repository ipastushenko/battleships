/** Elo rating for 1-vs-1 games. Pure functions, no I/O. */

export const START_RATING = 1000;
export const RATING_FLOOR = 100;
/** New players move faster until their rating settles. */
export const PROVISIONAL_GAMES = 30;
export const K_PROVISIONAL = 40;
export const K_ESTABLISHED = 20;

export interface EloPlayer {
  rating: number;
  /** Rated games played before this one. */
  games: number;
}

export function kFactor(games: number): number {
  return games < PROVISIONAL_GAMES ? K_PROVISIONAL : K_ESTABLISHED;
}

/** Probability that a player rated `rating` beats one rated `opponent`. */
export function expectedScore(rating: number, opponent: number): number {
  return 1 / (1 + 10 ** ((opponent - rating) / 400));
}

/** New ratings after `winner` beat `loser`. Each side uses its own K. */
export function ratingsAfterWin(
  winner: EloPlayer,
  loser: EloPlayer,
): { winner: number; loser: number } {
  const expectedWin = expectedScore(winner.rating, loser.rating);
  const expectedLoss = expectedScore(loser.rating, winner.rating);
  return {
    winner: Math.max(
      RATING_FLOOR,
      Math.round(winner.rating + kFactor(winner.games) * (1 - expectedWin)),
    ),
    loser: Math.max(
      RATING_FLOOR,
      Math.round(loser.rating + kFactor(loser.games) * (0 - expectedLoss)),
    ),
  };
}
