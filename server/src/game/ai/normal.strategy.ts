import type { Coord } from '../../models/coord.model.js';
import { coordKey, sideNeighbours } from '../coords.js';
import { pick } from '../random.js';

import type { AiStrategy } from './ai.types.js';
import { analyseTarget } from './target-analysis.js';

/** Open cells that extend a straight line of hits at either end. */
function lineExtensions(hits: readonly Coord[], openKeys: ReadonlySet<string>): Coord[] {
  const sameRow = hits.every((h) => h.y === hits[0]?.y);
  const sameColumn = hits.every((h) => h.x === hits[0]?.x);
  if (hits.length < 2 || (!sameRow && !sameColumn)) return [];
  const xs = hits.map((h) => h.x);
  const ys = hits.map((h) => h.y);
  const ends: Coord[] = sameRow
    ? [
        { x: Math.min(...xs) - 1, y: ys[0] ?? 0 },
        { x: Math.max(...xs) + 1, y: ys[0] ?? 0 },
      ]
    : [
        { x: xs[0] ?? 0, y: Math.min(...ys) - 1 },
        { x: xs[0] ?? 0, y: Math.max(...ys) + 1 },
      ];
  return ends.filter((cell) => openKeys.has(coordKey(cell)));
}

/**
 * Normal: hunt randomly; after a hit, shoot the hit cells' side neighbours until the ship sinks.
 * It prefers continuing a straight line but doesn't rely on it, so L and square ships get finished too.
 */
export const normalStrategy: AiStrategy = {
  chooseShot(ruleset, target, random) {
    const analysis = analyseTarget(ruleset, target);
    if (analysis.unfinishedHits.length === 0) return pick(random, analysis.open);

    const preferred = lineExtensions(analysis.unfinishedHits, analysis.openKeys);
    if (preferred.length > 0) return pick(random, preferred);

    const around = analysis.unfinishedHits
      .flatMap((hit) => sideNeighbours(hit, ruleset.boardSize))
      .filter((cell) => analysis.openKeys.has(coordKey(cell)));
    return pick(random, around.length > 0 ? around : analysis.open);
  },
};
