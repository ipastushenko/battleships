import type { Coord } from '../../models/coord.model.js';
import type { TargetBoardView } from '../../models/player-view.model.js';
import { coordKey } from '../coords.js';
import type { Ruleset } from '../rules/index.js';

/** Facts about the enemy board derived from what the shooter can see. */
export interface TargetAnalysis {
  /** Cells that can still be shot. */
  open: Coord[];
  openKeys: Set<string>;
  /** Hits that don't belong to a sunk ship yet: a ship is still there. */
  unfinishedHits: Coord[];
  unfinishedHitKeys: Set<string>;
  /** Sizes of ships not sunk yet (one entry per ship). */
  remainingSizes: number[];
}

export function analyseTarget(ruleset: Ruleset, target: TargetBoardView): TargetAnalysis {
  const closed = new Set<string>([...target.shots, ...target.autoMarked].map(coordKey));
  const open: Coord[] = [];
  for (let y = 0; y < ruleset.boardSize; y++) {
    for (let x = 0; x < ruleset.boardSize; x++) {
      if (!closed.has(coordKey({ x, y }))) open.push({ x, y });
    }
  }

  const sunkCells = new Set(target.sunkShips.flatMap((ship) => ship.cells).map(coordKey));
  const unfinishedHits = target.shots
    .filter((shot) => shot.result === 'hit' && !sunkCells.has(coordKey(shot)))
    .map(({ x, y }) => ({ x, y }));

  const remainingSizes = ruleset.fleet.flatMap((entry) =>
    Array<number>(entry.count).fill(entry.size),
  );
  for (const ship of target.sunkShips) {
    const index = remainingSizes.indexOf(ship.cells.length);
    if (index >= 0) remainingSizes.splice(index, 1);
  }

  return {
    open,
    openKeys: new Set(open.map(coordKey)),
    unfinishedHits,
    unfinishedHitKeys: new Set(unfinishedHits.map(coordKey)),
    remainingSizes,
  };
}
