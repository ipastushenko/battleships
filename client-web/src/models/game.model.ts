import type { Coord } from './coord.model';
import type { Rules, ShapeId } from './rules.model';

export type Side = 'you' | 'opponent';
export type ShotResult = 'miss' | 'hit' | 'sunk';
export type GameStatus = 'waiting' | 'placement' | 'playing' | 'finished' | 'cancelled';
export type FinishReason = 'all_sunk' | 'resigned' | 'cancelled' | 'abandoned' | 'timeout';
export type AiLevel = 'easy' | 'normal' | 'hard';

export interface Ship {
  id: string;
  shape: ShapeId;
  cells: Coord[];
}

export interface Shot extends Coord {
  seq: number;
  result: ShotResult;
}

export interface Move extends Shot {
  by: Side;
  /** e.g. "B5" */
  coord: string;
}

/** One player's view of a game, exactly as the server sends it. */
export interface GameView {
  gameUid: string;
  code: string | null;
  rules: Rules;
  status: GameStatus;
  vsComputer: boolean;
  aiLevel: AiLevel | null;
  /** Ranked game: the result changes both ratings. */
  rated: boolean;
  you: {
    seat: 1 | 2;
    nickname: string;
    /** Set in rated games only. */
    rating: number | null;
    ready: boolean;
    ships: Ship[];
    shotsReceived: Shot[];
    autoMarked: Coord[];
  };
  opponent: {
    nickname: string | null;
    rating: number | null;
    isComputer: boolean;
    online: boolean;
    ready: boolean;
    shots: Shot[];
    autoMarked: Coord[];
    sunkShips: Ship[];
    revealedShips: Ship[] | null;
  };
  turn: Side | null;
  winner: Side | null;
  finishReason: FinishReason | null;
  moveCount: number;
  moves: Move[];
  /** Rated games: time left for placement (both) or for the current move. */
  clock: { msLeft: number } | null;
  /** How a decided rated game changed both ratings. */
  ratingChange: { you: RatingDelta; opponent: RatingDelta } | null;
}

export interface RatingDelta {
  before: number;
  after: number;
}

export interface SeatedGame {
  game: GameView;
  /** Secret for "continue on another device"; only sent when the seat was just taken. */
  seatToken: string | null;
}

export type OpenResult =
  | { kind: 'seated'; game: GameView }
  | { kind: 'joinable'; preview: { gameUid: string; rules: Rules; hostNickname: string | null } }
  | { kind: 'full' };

/** A single shot as it happens. */
export interface ShotEvent extends Coord {
  gameUid: string;
  seq: number;
  by: Side;
  coord: string;
  result: ShotResult;
  sunkShip: { shape: ShapeId; cells: Coord[] } | null;
  autoMarked: Coord[];
  nextTurn: Side | null;
}

export interface CreateGameOptions {
  vsComputer: boolean;
  aiLevel?: AiLevel;
}
