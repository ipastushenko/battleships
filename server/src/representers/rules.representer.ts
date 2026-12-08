import type { Ruleset, RulesetStatus } from '../game/rules/index.js';
import { shapeAllowsMirror, shapeCells } from '../game/shape-catalogue.js';
import type { Coord } from '../models/coord.model.js';
import type { ShapeId } from '../models/ship.model.js';

import { represent, type Representation } from './representation.js';

export interface RulesData {
  version: number;
  status: RulesetStatus;
  boardSize: number;
  fleet: { size: number; count: number; shapes: ShapeId[] }[];
  /** Base cells of every shape the fleet uses; clients derive rotations from them. */
  shapes: Partial<Record<ShapeId, { cells: Coord[]; allowMirror: boolean }>>;
  noTouch: Ruleset['noTouch'];
  extraShotOnHit: boolean;
  autoMarkAroundSunk: boolean;
}

export type RulesBody = Representation<RulesData>;
export type RulesListBody = Representation<{ rules: RulesData[] }>;

function rulesData(ruleset: Ruleset): RulesData {
  const shapes: RulesData['shapes'] = {};
  for (const entry of ruleset.fleet) {
    for (const id of entry.shapes) {
      shapes[id] = { cells: shapeCells(id), allowMirror: shapeAllowsMirror(id) };
    }
  }
  return {
    version: ruleset.version,
    status: ruleset.status,
    boardSize: ruleset.boardSize,
    fleet: ruleset.fleet.map((entry) => ({
      size: entry.size,
      count: entry.count,
      shapes: [...entry.shapes],
    })),
    shapes,
    noTouch: ruleset.noTouch,
    extraShotOnHit: ruleset.extraShotOnHit,
    autoMarkAroundSunk: ruleset.autoMarkAroundSunk,
  };
}

/** A rules version descriptor: clients draw boards and placement from it, not from constants. */
export const RulesRepresenter = {
  data: rulesData,

  one(ruleset: Ruleset): RulesBody {
    return represent(rulesData(ruleset));
  },

  list(rulesets: readonly Ruleset[]): RulesListBody {
    return represent({ rules: rulesets.map(rulesData) });
  },
};
