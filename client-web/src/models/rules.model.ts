import type { Coord } from './coord.model';

export type ShapeId = string;

export interface FleetEntry {
  /** Cells per ship in this group. */
  size: number;
  /** How many ships of this size. */
  count: number;
  /** Shapes a player may pick for each ship of this size. */
  shapes: ShapeId[];
}

export interface ShapeDescriptor {
  /** Base orientation; rotations (and mirror if allowed) are derived on the client. */
  cells: Coord[];
  allowMirror: boolean;
}

/** Rules descriptor sent by the server with every game, so old versions render correctly. */
export interface Rules {
  version: number;
  status: 'playable' | 'legacy';
  boardSize: number;
  fleet: FleetEntry[];
  shapes: Partial<Record<ShapeId, ShapeDescriptor>>;
  noTouch: 'sides' | 'sides-and-corners';
  extraShotOnHit: boolean;
  autoMarkAroundSunk: boolean;
}
