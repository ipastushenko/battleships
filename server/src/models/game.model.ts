import type { Ship } from './ship.model.js';
import type { Shot } from './shot.model.js';

/** Seat 1 = creator; seat 2 = second player or the computer. */
export type Seat = 1 | 2;
export const SEATS: readonly Seat[] = [1, 2];

export type GameStatus = 'waiting' | 'placement' | 'playing' | 'finished' | 'cancelled';
export type FinishReason = 'all_sunk' | 'resigned' | 'cancelled' | 'abandoned' | 'timeout';
export type AiLevel = 'easy' | 'normal' | 'hard';

export interface SeatState {
  ready: boolean;
  /** This seat's own fleet (secret until sunk or the game ends). */
  ships: Ship[];
  /** Shots fired at this seat's board. */
  shotsReceived: Shot[];
}

/** Everything the rules engine needs; changes with every action. */
export interface GameCore {
  status: GameStatus;
  turn: Seat | null;
  seats: Record<Seat, SeatState>;
  winnerSeat: Seat | null;
  finishReason: FinishReason | null;
  moveCount: number;
}

/** A game with its identity and settings. */
export interface Game extends GameCore {
  uid: string;
  rulesVersion: number;
  isPublic: boolean;
  /** Set for games against the computer (seat 2). */
  aiLevel: AiLevel | null;
  /** Ranked game: the result changes both players' Elo. */
  rated: boolean;
  /** Rated games: when the current phase or move times out. */
  deadlineAt: Date | null;
  updatedAt: Date;
  finishedAt: Date | null;
}

/** Stored form of the changing part of a game (`games.state` jsonb). */
export interface GameStateDoc {
  schemaVersion: 1;
  turn: Seat | null;
  seats: Record<Seat, SeatState>;
  moveCount: number;
}
