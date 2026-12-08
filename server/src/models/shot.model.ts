import type { Coord } from './coord.model.js';

export type ShotResult = 'miss' | 'hit' | 'sunk';

/** A shot that landed on a board. `seq` is the game-wide move number (1, 2, 3…). */
export interface Shot extends Coord {
  seq: number;
  result: ShotResult;
}
