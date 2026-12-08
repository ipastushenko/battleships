import type { Coord } from '../../models/coord.model.js';
import type { TargetBoardView } from '../../models/player-view.model.js';
import type { Random } from '../random.js';
import type { Ruleset } from '../rules/index.js';

/**
 * A computer strategy. It only receives what a human would see of the enemy board
 * (TargetBoardView), so it can't cheat.
 */
export interface AiStrategy {
  chooseShot: (ruleset: Ruleset, target: TargetBoardView, random: Random) => Coord;
}
