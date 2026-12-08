import type { Coord } from '@/models/coord.model';
import type { GameView, Move, Ship, Shot } from '@/models/game.model';
import type { Rules } from '@/models/rules.model';

import { coordKey } from './orientations';
import { neighbours } from './placement';

function toShot(move: Move): Shot {
  return { seq: move.seq, x: move.x, y: move.y, result: move.result };
}

function sunkAmong(ships: readonly Ship[], shots: readonly Shot[]): Ship[] {
  const hits = new Set(shots.filter((s) => s.result !== 'miss').map(coordKey));
  return ships.filter((ship) => ship.cells.every((c) => hits.has(coordKey(c))));
}

/** Cells around sunk ships that the rules mark automatically (same rule as the server). */
function autoMarked(rules: Rules, sunk: readonly Ship[], shots: readonly Shot[]): Coord[] {
  if (!rules.autoMarkAroundSunk) return [];
  const taken = new Set(shots.map(coordKey));
  for (const ship of sunk) for (const cell of ship.cells) taken.add(coordKey(cell));
  const marked = new Map<string, Coord>();
  for (const ship of sunk) {
    for (const cell of ship.cells) {
      for (const n of neighbours(rules, cell)) {
        const inside = n.x >= 0 && n.y >= 0 && n.x < rules.boardSize && n.y < rules.boardSize;
        if (inside && !taken.has(coordKey(n))) marked.set(coordKey(n), n);
      }
    }
  }
  return [...marked.values()];
}

/**
 * A finished game as it was after `step` moves (0 = before the first shot).
 * Built only from the final view: both fleets plus the ordered move log.
 */
export function replayView(game: GameView, step: number): GameView {
  const moves = game.moves.slice(0, Math.max(0, Math.min(step, game.moves.length)));
  const shotsAtYou = moves.filter((m) => m.by === 'opponent').map(toShot);
  const shotsByYou = moves.filter((m) => m.by === 'you').map(toShot);
  const enemyFleet = game.opponent.revealedShips ?? game.opponent.sunkShips;
  const yourSunk = sunkAmong(game.you.ships, shotsAtYou);
  const enemySunk = sunkAmong(enemyFleet, shotsByYou);
  return {
    ...game,
    moveCount: moves.length,
    moves,
    you: {
      ...game.you,
      shotsReceived: shotsAtYou,
      autoMarked: autoMarked(game.rules, yourSunk, shotsAtYou),
    },
    opponent: {
      ...game.opponent,
      shots: shotsByYou,
      sunkShips: enemySunk,
      autoMarked: autoMarked(game.rules, enemySunk, shotsByYou),
    },
  };
}
