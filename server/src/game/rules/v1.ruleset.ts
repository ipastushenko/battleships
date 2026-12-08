import type { Ruleset } from './ruleset.types.js';

/**
 * Rules v1 (MVP). FROZEN once released: games played with v1 must replay identically forever.
 * - 10×10 board
 * - 1× 4 cells (straight, square or L incl. mirrored), 2× 3 cells (straight or L),
 *   3× 2 cells, 4× 1 cell
 * - ships never touch, not even at corners
 * - a hit gives another shot; cells around a sunk ship are marked automatically
 */
export const RULESET_V1: Ruleset = Object.freeze({
  version: 1,
  status: 'playable',
  boardSize: 10,
  fleet: Object.freeze([
    Object.freeze({ size: 4, count: 1, shapes: Object.freeze(['I4', 'O4', 'L4'] as const) }),
    Object.freeze({ size: 3, count: 2, shapes: Object.freeze(['I3', 'L3'] as const) }),
    Object.freeze({ size: 2, count: 3, shapes: Object.freeze(['I2'] as const) }),
    Object.freeze({ size: 1, count: 4, shapes: Object.freeze(['I1'] as const) }),
  ]),
  noTouch: 'sides-and-corners',
  extraShotOnHit: true,
  autoMarkAroundSunk: true,
});
