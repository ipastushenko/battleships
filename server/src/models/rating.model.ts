import type { Seat } from './game.model.js';

/** A seat's rating in a rated game: current, and the change once the game is decided. */
export interface SeatRating {
  rating: number;
  change: { before: number; after: number } | null;
}

export type GameRatings = Record<Seat, SeatRating>;
