import type { Coord } from '@/models/coord.model';
import type { GameView, Ship, Shot } from '@/models/game.model';

import { coordKey } from './orientations';

/** What one board cell shows. */
export type CellKind = 'water' | 'ship' | 'hit' | 'sunk' | 'miss' | 'marked';

export type CellMap = Map<string, CellKind>;

function markShots(map: CellMap, shots: readonly Shot[]): void {
  for (const shot of shots) map.set(coordKey(shot), shot.result === 'miss' ? 'miss' : 'hit');
}

function markCells(map: CellMap, cells: readonly Coord[], kind: CellKind, onlyEmpty = false): void {
  for (const cell of cells) {
    if (!onlyEmpty || !map.has(coordKey(cell))) map.set(coordKey(cell), kind);
  }
}

function isSunk(ship: Ship, hits: ReadonlySet<string>): boolean {
  return ship.cells.every((c) => hits.has(coordKey(c)));
}

/** The player's own board: their ships and the opponent's shots. */
export function ownBoardCells(game: GameView): CellMap {
  const map: CellMap = new Map();
  const { ships, shotsReceived, autoMarked } = game.you;
  for (const ship of ships) markCells(map, ship.cells, 'ship');
  markShots(map, shotsReceived);
  const hits = new Set(shotsReceived.filter((s) => s.result !== 'miss').map(coordKey));
  for (const ship of ships) if (isSunk(ship, hits)) markCells(map, ship.cells, 'sunk');
  markCells(map, autoMarked, 'marked', true);
  return map;
}

/** The opponent's board: only what the player has found (and everything once the game ends). */
export function targetBoardCells(game: GameView): CellMap {
  const map: CellMap = new Map();
  const { shots, sunkShips, revealedShips, autoMarked } = game.opponent;
  markCells(map, revealedShips?.flatMap((s) => s.cells) ?? [], 'ship');
  markShots(map, shots);
  for (const ship of sunkShips) markCells(map, ship.cells, 'sunk');
  markCells(map, autoMarked, 'marked', true);
  return map;
}

/** The latest shot on each board, for highlighting. */
export function lastShots(game: GameView): { own: Coord | null; target: Coord | null } {
  const lastBy = (side: 'you' | 'opponent'): Coord | null => {
    for (let i = game.moves.length - 1; i >= 0; i--) {
      const move = game.moves[i];
      if (move?.by === side) return move;
    }
    return null;
  };
  const latest = game.moves.at(-1);
  return {
    own: latest?.by === 'opponent' ? lastBy('opponent') : null,
    target: latest?.by === 'you' ? lastBy('you') : null,
  };
}
