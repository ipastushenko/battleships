import type { Coord } from './coord.model.js';

/**
 * Every ship shape ever used by any rules version.
 * I = straight line, L = corner, O = square; the digit is the number of cells.
 */
export type ShapeId = 'I1' | 'I2' | 'I3' | 'L3' | 'I4' | 'O4' | 'L4';

/** A ship is a list of cells plus its declared shape (works for any shape). */
export interface Ship {
  id: string;
  shape: ShapeId;
  cells: Coord[];
}

/** A ship as submitted by a player during placement (ids are assigned by the server). */
export interface ShipPlacement {
  shape: ShapeId;
  cells: Coord[];
}
