import { otherSeat } from '../game/game-engine.js';
import { ownBoardView, targetBoardView } from '../game/player-view.js';
import type { Ruleset } from '../game/rules/index.js';
import type { Coord } from '../models/coord.model.js';
import type { AiLevel, FinishReason, Game, GameStatus, Seat } from '../models/game.model.js';
import type { Player } from '../models/player.model.js';
import type { GameRatings } from '../models/rating.model.js';
import type { Ship } from '../models/ship.model.js';
import type { Shot, ShotResult } from '../models/shot.model.js';
import { coordLabel } from '../utils/coord-label.js';

import { represent, type Representation } from './representation.js';
import { RulesRepresenter, type RulesData } from './rules.representer.js';
import { sideOf, type Side } from './shot.representer.js';

/** What a representer needs to show a game (a service snapshot fits this shape). */
export interface GameViewSource {
  game: Game;
  ruleset: Ruleset;
  code: string | null;
  seats: readonly { seat: Seat; player: Player }[];
  /** Present for rated games. */
  ratings?: GameRatings | null;
  /** Time left on a rated game's clock. */
  clock?: { msLeft: number } | null;
}

interface ShipData {
  id: string;
  shape: string;
  cells: Coord[];
}

interface ShotData {
  seq: number;
  x: number;
  y: number;
  result: ShotResult;
}

interface RatingChangeData {
  before: number;
  after: number;
}

interface MoveData extends ShotData {
  by: Side;
  coord: string;
}

export interface GameData {
  gameUid: string;
  /** Room code while someone can still join, otherwise null. */
  code: string | null;
  rules: RulesData;
  status: GameStatus;
  vsComputer: boolean;
  aiLevel: AiLevel | null;
  /** Ranked game: the result changes both players' rating. */
  rated: boolean;
  you: {
    seat: Seat;
    nickname: string;
    /** Rating in a rated game, otherwise null. */
    rating: number | null;
    ready: boolean;
    ships: ShipData[];
    shotsReceived: ShotData[];
    autoMarked: Coord[];
  };
  opponent: {
    /** null while nobody joined, or for the computer. */
    nickname: string | null;
    rating: number | null;
    isComputer: boolean;
    online: boolean;
    ready: boolean;
    /** Your shots at the opponent's board. */
    shots: ShotData[];
    autoMarked: Coord[];
    sunkShips: ShipData[];
    /** The whole enemy fleet, only once the game is over. */
    revealedShips: ShipData[] | null;
  };
  turn: Side | null;
  winner: Side | null;
  finishReason: FinishReason | null;
  moveCount: number;
  /** Move log, oldest first. */
  moves: MoveData[];
  /**
   * Rated games: time left for the current phase (placement: both players; battle: the
   * player to move). Relative, so the client's clock doesn't matter.
   */
  clock: { msLeft: number } | null;
  /** How a decided rated game changed both ratings; otherwise null. */
  ratingChange: { you: RatingChangeData; opponent: RatingChangeData } | null;
}

export type GameBody = Representation<{ game: GameData }>;
export type GameListBody = Representation<{ games: GameData[] }>;
export type SeatedGameBody = Representation<{ game: GameData; seatToken: string | null }>;
export type OpenGameBody = Representation<
  | { kind: 'seated'; game: GameData }
  | {
      kind: 'joinable';
      preview: { gameUid: string; rules: RulesData; hostNickname: string | null };
    }
  | { kind: 'full' }
>;

function shipData(ship: Ship): ShipData {
  return { id: ship.id, shape: ship.shape, cells: ship.cells.map(({ x, y }) => ({ x, y })) };
}

function shotData(shot: Shot): ShotData {
  return { seq: shot.seq, x: shot.x, y: shot.y, result: shot.result };
}

function coords(cells: readonly Coord[]): Coord[] {
  return cells.map(({ x, y }) => ({ x, y }));
}

/** Both boards' shots merged into one log: shots received by a seat were fired by the other seat. */
function moveLog(game: Game, viewer: Seat): MoveData[] {
  const moves: MoveData[] = [];
  for (const target of [1, 2] as const) {
    const by = sideOf(otherSeat(target), viewer);
    for (const shot of game.seats[target].shotsReceived) {
      moves.push({ ...shotData(shot), by, coord: coordLabel(shot.x, shot.y) });
    }
  }
  return moves.sort((a, b) => a.seq - b.seq);
}

function nicknameAt(source: GameViewSource, seat: Seat): string | null {
  return source.seats.find((s) => s.seat === seat)?.player.nickname ?? null;
}

function ratingChangeData(ratings: GameRatings | null, viewer: Seat): GameData['ratingChange'] {
  const you = ratings?.[viewer].change;
  const opponent = ratings?.[otherSeat(viewer)].change;
  if (!you || !opponent) return null;
  return {
    you: { before: you.before, after: you.after },
    opponent: { before: opponent.before, after: opponent.after },
  };
}

function relative(seat: Seat | null, viewer: Seat): Side | null {
  return seat === null ? null : sideOf(seat, viewer);
}

/** The game as one seat may see it. Unsunk enemy ships are never included before the end. */
function gameData(source: GameViewSource, viewer: Seat, opponentOnline: boolean): GameData {
  const { game, ruleset } = source;
  const own = ownBoardView(ruleset, game, viewer);
  const target = targetBoardView(ruleset, game, viewer);
  const vsComputer = game.aiLevel !== null;
  const opponentSeat = otherSeat(viewer);
  const ratings = game.rated ? (source.ratings ?? null) : null;
  return {
    gameUid: game.uid,
    code: game.status === 'waiting' ? source.code : null,
    rules: RulesRepresenter.data(ruleset),
    status: game.status,
    vsComputer,
    aiLevel: game.aiLevel,
    rated: game.rated,
    you: {
      seat: viewer,
      nickname: nicknameAt(source, viewer) ?? '',
      rating: ratings?.[viewer].rating ?? null,
      ready: own.ready,
      ships: own.ships.map(shipData),
      shotsReceived: own.shotsReceived.map(shotData),
      autoMarked: coords(own.autoMarked),
    },
    opponent: {
      nickname: vsComputer ? null : nicknameAt(source, opponentSeat),
      rating: ratings?.[opponentSeat].rating ?? null,
      isComputer: vsComputer,
      online: vsComputer || opponentOnline,
      ready: target.ready,
      shots: target.shots.map(shotData),
      autoMarked: coords(target.autoMarked),
      sunkShips: target.sunkShips.map(shipData),
      revealedShips: target.revealedShips?.map(shipData) ?? null,
    },
    turn: relative(game.turn, viewer),
    winner: relative(game.winnerSeat, viewer),
    finishReason: game.finishReason,
    moveCount: game.moveCount,
    moves: moveLog(game, viewer),
    clock: source.clock ? { msLeft: source.clock.msLeft } : null,
    ratingChange: ratingChangeData(ratings, viewer),
  };
}

export const GameRepresenter = {
  data: gameData,

  forViewer(source: GameViewSource, viewer: Seat, opponentOnline: boolean): GameBody {
    return represent({ game: gameData(source, viewer, opponentOnline) });
  },

  list(
    items: readonly { source: GameViewSource; viewer: Seat; opponentOnline: boolean }[],
  ): GameListBody {
    return represent({
      games: items.map((item) => gameData(item.source, item.viewer, item.opponentOnline)),
    });
  },

  /** After create/join: the seat token is sent only when the seat was just taken. */
  seated(
    source: GameViewSource,
    viewer: Seat,
    opponentOnline: boolean,
    seatToken: string | null,
  ): SeatedGameBody {
    return represent({ game: gameData(source, viewer, opponentOnline), seatToken });
  },

  seatedOpen(source: GameViewSource, viewer: Seat, opponentOnline: boolean): OpenGameBody {
    return represent({ kind: 'seated' as const, game: gameData(source, viewer, opponentOnline) });
  },

  /** An outsider opened an invite link: only what's needed to decide to join. */
  joinable(source: GameViewSource): OpenGameBody {
    return represent({
      kind: 'joinable' as const,
      preview: {
        gameUid: source.game.uid,
        rules: RulesRepresenter.data(source.ruleset),
        hostNickname: nicknameAt(source, 1),
      },
    });
  },

  full(): OpenGameBody {
    return represent({ kind: 'full' as const });
  },
};
