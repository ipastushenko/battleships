import type { Coord } from '../../models/coord.model.js';
import type { ShapeId } from '../../models/ship.model.js';
import { coordKey } from '../coords.js';
import { pick } from '../random.js';
import type { Ruleset } from '../rules/index.js';
import { shapeOrientations } from '../shape-catalogue.js';

import type { AiStrategy } from './ai.types.js';
import { analyseTarget, type TargetAnalysis } from './target-analysis.js';

/** Extra weight for placements that explain hits we haven't finished yet. */
const UNFINISHED_HIT_WEIGHT = 40;

function shapesForSize(ruleset: Ruleset, size: number): readonly ShapeId[] {
  return ruleset.fleet.find((entry) => entry.size === size)?.shapes ?? [];
}

/**
 * Probability map: for every remaining ship, every allowed shape and orientation, and every
 * position, count placements consistent with what we know. Cells covered by more placements
 * are more likely to hold a ship. With unfinished hits, only placements covering them count.
 */
function scoreCells(ruleset: Ruleset, analysis: TargetAnalysis): Map<string, number> {
  const scores = new Map<string, number>();
  const targetMode = analysis.unfinishedHits.length > 0;

  for (const size of analysis.remainingSizes) {
    for (const shape of shapesForSize(ruleset, size)) {
      for (const orientation of shapeOrientations(shape)) {
        const width = Math.max(...orientation.map((c) => c.x)) + 1;
        const height = Math.max(...orientation.map((c) => c.y)) + 1;
        for (let dy = 0; dy <= ruleset.boardSize - height; dy++) {
          for (let dx = 0; dx <= ruleset.boardSize - width; dx++) {
            scorePlacement(orientation, dx, dy, analysis, targetMode, scores);
          }
        }
      }
    }
  }
  return scores;
}

function scorePlacement(
  orientation: readonly Coord[],
  dx: number,
  dy: number,
  analysis: TargetAnalysis,
  targetMode: boolean,
  scores: Map<string, number>,
): void {
  let coveredHits = 0;
  const keys: string[] = [];
  for (const cell of orientation) {
    const key = coordKey({ x: cell.x + dx, y: cell.y + dy });
    if (analysis.unfinishedHitKeys.has(key)) coveredHits++;
    else if (!analysis.openKeys.has(key)) return; // miss, marked or part of a sunk ship
    keys.push(key);
  }
  if (targetMode && coveredHits === 0) return;
  const weight = 1 + coveredHits * UNFINISHED_HIT_WEIGHT;
  for (const key of keys) {
    if (analysis.openKeys.has(key)) scores.set(key, (scores.get(key) ?? 0) + weight);
  }
}

/** Hard: shoots the cell most likely to contain a ship. */
export const hardStrategy: AiStrategy = {
  chooseShot(ruleset, target, random) {
    const analysis = analyseTarget(ruleset, target);
    const scores = scoreCells(ruleset, analysis);
    let best: Coord[] = [];
    let bestScore = 0;
    for (const cell of analysis.open) {
      const score = scores.get(coordKey(cell)) ?? 0;
      if (score > bestScore) {
        best = [cell];
        bestScore = score;
      } else if (score === bestScore && score > 0) {
        best.push(cell);
      }
    }
    return pick(random, best.length > 0 ? best : analysis.open);
  },
};
