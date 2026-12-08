import { AppError } from '../../errors/app-error.js';
import { ErrorCode } from '../../errors/error-codes.js';

import type { Ruleset } from './ruleset.types.js';
import { RULESET_V1 } from './v1.ruleset.js';

export type { FleetEntry, Ruleset, RulesetStatus } from './ruleset.types.js';

/** Every rules version ever released. Versions are never removed. */
const RULESETS: ReadonlyMap<number, Ruleset> = new Map([[RULESET_V1.version, RULESET_V1]]);

/** Version used for new games unless another playable version is requested. */
export const LATEST_RULES_VERSION = Math.max(...RULESETS.keys());

export function listRulesets(): Ruleset[] {
  return [...RULESETS.values()].sort((a, b) => a.version - b.version);
}

/** Ruleset of an existing game. Throws if the version is unknown (data corruption). */
export function getRuleset(version: number): Ruleset {
  const ruleset = RULESETS.get(version);
  if (!ruleset) throw new Error(`Unknown rules version ${version}`);
  return ruleset;
}

/** Ruleset for a NEW game: must exist and be playable. */
export function getPlayableRuleset(version: number = LATEST_RULES_VERSION): Ruleset {
  const ruleset = RULESETS.get(version);
  if (ruleset?.status !== 'playable') {
    throw new AppError(
      ErrorCode.RULES_VERSION_NOT_PLAYABLE,
      `Rules version ${version} is not available for new games`,
    );
  }
  return ruleset;
}

/** Total number of ships in a fleet. */
export function fleetShipCount(ruleset: Ruleset): number {
  return ruleset.fleet.reduce((sum, entry) => sum + entry.count, 0);
}
