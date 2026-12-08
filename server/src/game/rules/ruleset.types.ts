import type { ShapeId } from '../../models/ship.model.js';

export interface FleetEntry {
  /** Number of cells of each ship in this group. */
  size: number;
  /** How many ships of this size. */
  count: number;
  /** Shapes a player may choose for each ship of this size. */
  shapes: readonly ShapeId[];
}

/** playable: new games allowed. legacy: no new games, existing games still work and display. */
export type RulesetStatus = 'playable' | 'legacy';

/**
 * One immutable version of the game rules. Never edit a released ruleset:
 * add a new version instead, so old games keep working forever.
 */
export interface Ruleset {
  version: number;
  status: RulesetStatus;
  boardSize: number;
  fleet: readonly FleetEntry[];
  /** Which ships may not touch: sides only, or sides and corners. */
  noTouch: 'sides' | 'sides-and-corners';
  /** A hit (or sink) lets the shooter fire again. */
  extraShotOnHit: boolean;
  /** When a ship sinks, cells around it are marked as misses automatically. */
  autoMarkAroundSunk: boolean;
}
