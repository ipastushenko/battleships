import { describe, expect, it } from 'vitest';

import { cellsMatchShape, shapeOrientations } from '../../../src/game/shape-catalogue.js';

describe('shape catalogue', () => {
  it.each([
    ['I1', 1],
    ['I2', 2],
    ['I3', 2],
    ['L3', 4],
    ['I4', 2],
    ['O4', 1],
    ['L4', 8],
  ] as const)('%s has %i distinct orientations', (shape, count) => {
    expect(shapeOrientations(shape)).toHaveLength(count);
  });

  it('recognises every orientation of L4, including the mirrored J, at any position', () => {
    for (const orientation of shapeOrientations('L4')) {
      const moved = orientation.map((c) => ({ x: c.x + 5, y: c.y + 3 }));
      expect(cellsMatchShape(moved, 'L4')).toBe(true);
    }
  });

  it('rejects T and S shapes as L4', () => {
    const t = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
      { x: 1, y: 1 },
    ];
    const s = [
      { x: 1, y: 0 },
      { x: 2, y: 0 },
      { x: 0, y: 1 },
      { x: 1, y: 1 },
    ];
    expect(cellsMatchShape(t, 'L4')).toBe(false);
    expect(cellsMatchShape(s, 'L4')).toBe(false);
  });

  it('rejects a diagonal line as I3 and a declared shape that does not fit', () => {
    expect(
      cellsMatchShape(
        [
          { x: 0, y: 0 },
          { x: 1, y: 1 },
          { x: 2, y: 2 },
        ],
        'I3',
      ),
    ).toBe(false);
    expect(
      cellsMatchShape(
        [
          { x: 0, y: 0 },
          { x: 1, y: 0 },
          { x: 0, y: 1 },
        ],
        'I3',
      ),
    ).toBe(false);
    expect(
      cellsMatchShape(
        [
          { x: 0, y: 0 },
          { x: 1, y: 0 },
          { x: 0, y: 1 },
        ],
        'L3',
      ),
    ).toBe(true);
  });
});
