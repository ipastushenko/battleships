import type { GameCore, Seat } from '../models/game.model.js';
import type { OwnBoardView, PlayerGameView, TargetBoardView } from '../models/player-view.model.js';

import { autoMarkedCells, sunkShips } from './board.js';
import { otherSeat } from './game-engine.js';
import type { Ruleset } from './rules/index.js';

function relative(seat: Seat | null, viewer: Seat): 'you' | 'opponent' | null {
  if (seat === null) return null;
  return seat === viewer ? 'you' : 'opponent';
}

/** The viewer's own board, fully visible. */
export function ownBoardView(ruleset: Ruleset, core: GameCore, viewer: Seat): OwnBoardView {
  const seat = core.seats[viewer];
  return {
    ready: seat.ready,
    ships: structuredClone(seat.ships),
    shotsReceived: structuredClone(seat.shotsReceived),
    autoMarked: autoMarkedCells(ruleset, seat),
  };
}

/**
 * The opponent's board as `viewer` may see it. This is the game rule that hides ships:
 * unsunk enemy ships are never included until the game is over.
 */
export function targetBoardView(ruleset: Ruleset, core: GameCore, viewer: Seat): TargetBoardView {
  const enemy = core.seats[otherSeat(viewer)];
  const gameOver = core.status === 'finished' || core.status === 'cancelled';
  return {
    ready: enemy.ready,
    shots: structuredClone(enemy.shotsReceived),
    autoMarked: autoMarkedCells(ruleset, enemy),
    sunkShips: structuredClone(sunkShips(enemy)),
    revealedShips: gameOver ? structuredClone(enemy.ships) : null,
  };
}

export function toPlayerView(ruleset: Ruleset, core: GameCore, viewer: Seat): PlayerGameView {
  return {
    status: core.status,
    seat: viewer,
    turn: relative(core.turn, viewer),
    winner: relative(core.winnerSeat, viewer),
    finishReason: core.finishReason,
    moveCount: core.moveCount,
    own: ownBoardView(ruleset, core, viewer),
    target: targetBoardView(ruleset, core, viewer),
  };
}
