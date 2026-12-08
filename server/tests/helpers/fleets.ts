import type { ShipPlacement } from '../../src/models/ship.model.js';

/**
 * A fixed valid fleet for rules v1 (10×10, no touching):
 *
 *     0 1 2 3 4 5 6 7 8 9
 *  0  L . . I I I . L L .
 *  1  L . . . . . . L . .
 *  2  L L . D D . . . . .
 *  3  . . . . . . D . . D
 *  4  . . . . . . D . . D
 *  5  S . . . . . . . . .
 *  6  . . . . . . . . . .
 *  7  . . S . . . . . . .
 *  8  . . . . . . . . . .
 *  9  . . . . . S . . . S
 */
export function fixedFleetV1(): ShipPlacement[] {
  return [
    {
      shape: 'L4',
      cells: [
        { x: 0, y: 0 },
        { x: 0, y: 1 },
        { x: 0, y: 2 },
        { x: 1, y: 2 },
      ],
    },
    {
      shape: 'I3',
      cells: [
        { x: 3, y: 0 },
        { x: 4, y: 0 },
        { x: 5, y: 0 },
      ],
    },
    {
      shape: 'L3',
      cells: [
        { x: 7, y: 0 },
        { x: 8, y: 0 },
        { x: 7, y: 1 },
      ],
    },
    {
      shape: 'I2',
      cells: [
        { x: 3, y: 2 },
        { x: 4, y: 2 },
      ],
    },
    {
      shape: 'I2',
      cells: [
        { x: 6, y: 3 },
        { x: 6, y: 4 },
      ],
    },
    {
      shape: 'I2',
      cells: [
        { x: 9, y: 3 },
        { x: 9, y: 4 },
      ],
    },
    { shape: 'I1', cells: [{ x: 0, y: 5 }] },
    { shape: 'I1', cells: [{ x: 2, y: 7 }] },
    { shape: 'I1', cells: [{ x: 5, y: 9 }] },
    { shape: 'I1', cells: [{ x: 9, y: 9 }] },
  ];
}
