import type { Coord } from './coord.model.js';
import type { FinishReason, GameStatus, Seat } from './game.model.js';
import type { Ship } from './ship.model.js';
import type { Shot } from './shot.model.js';

/** The viewer's own board: everything is visible. */
export interface OwnBoardView {
  ready: boolean;
  ships: Ship[];
  shotsReceived: Shot[];
  autoMarked: Coord[];
}

/** The opponent's board as the viewer may see it: only results of the viewer's shots. */
export interface TargetBoardView {
  ready: boolean;
  shots: Shot[];
  autoMarked: Coord[];
  sunkShips: Ship[];
  /** The full enemy fleet, only once the game is over. */
  revealedShips: Ship[] | null;
}

/** What one seat is allowed to know about a game. */
export interface PlayerGameView {
  status: GameStatus;
  seat: Seat;
  turn: 'you' | 'opponent' | null;
  winner: 'you' | 'opponent' | null;
  finishReason: FinishReason | null;
  moveCount: number;
  own: OwnBoardView;
  target: TargetBoardView;
}
