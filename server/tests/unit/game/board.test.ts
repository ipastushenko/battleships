import { describe, expect, it } from 'vitest';

import { randomFleet, validateFleet } from '../../../src/game/board.js';
import { seededRandom } from '../../../src/game/random.js';
import { RULESET_V1 } from '../../../src/game/rules/v1.ruleset.js';
import type { ShipPlacement } from '../../../src/models/ship.model.js';
import { fixedFleetV1 } from '../../helpers/fleets.js';

function withShip(index: number, ship: ShipPlacement): ShipPlacement[] {
  const fleet = fixedFleetV1();
  fleet[index] = ship;
  return fleet;
}

describe('validateFleet (rules v1)', () => {
  it('accepts a valid fleet and assigns ship ids', () => {
    const ships = validateFleet(RULESET_V1, fixedFleetV1());
    expect(ships.map((s) => s.id)).toEqual([
      's1',
      's2',
      's3',
      's4',
      's5',
      's6',
      's7',
      's8',
      's9',
      's10',
    ]);
  });

  it('accepts the 4-cell ship as straight, square, L and mirrored J', () => {
    const variants: ShipPlacement[] = [
      {
        shape: 'I4',
        cells: [
          { x: 0, y: 0 },
          { x: 0, y: 1 },
          { x: 0, y: 2 },
          { x: 0, y: 3 },
        ],
      },
      {
        shape: 'O4',
        cells: [
          { x: 0, y: 0 },
          { x: 1, y: 0 },
          { x: 0, y: 1 },
          { x: 1, y: 1 },
        ],
      },
      {
        shape: 'L4',
        cells: [
          { x: 1, y: 0 },
          { x: 1, y: 1 },
          { x: 1, y: 2 },
          { x: 0, y: 2 },
        ],
      },
    ];
    for (const variant of variants) {
      expect(() => validateFleet(RULESET_V1, withShip(0, variant))).not.toThrow();
    }
  });

  it.each<[string, ShipPlacement[]]>([
    ['too few ships', fixedFleetV1().slice(1)],
    [
      'a shape not allowed for its size',
      withShip(1, {
        shape: 'I3',
        cells: [
          { x: 3, y: 0 },
          { x: 4, y: 0 },
          { x: 5, y: 1 },
        ],
      }),
    ],
    [
      'a T-shaped 4-cell ship',
      withShip(0, {
        shape: 'L4',
        cells: [
          { x: 0, y: 0 },
          { x: 1, y: 0 },
          { x: 2, y: 0 },
          { x: 1, y: 1 },
        ],
      }),
    ],
    ['a ship outside the board', withShip(9, { shape: 'I1', cells: [{ x: 10, y: 9 }] })],
    ['overlapping ships', withShip(9, { shape: 'I1', cells: [{ x: 2, y: 7 }] })],
    ['ships touching at a corner', withShip(9, { shape: 'I1', cells: [{ x: 3, y: 8 }] })],
    ['ships touching at a side', withShip(9, { shape: 'I1', cells: [{ x: 1, y: 5 }] })],
    [
      'the same cell twice',
      withShip(3, {
        shape: 'I2',
        cells: [
          { x: 3, y: 2 },
          { x: 3, y: 2 },
        ],
      }),
    ],
  ])('rejects %s', (_name, fleet) => {
    expect(() => validateFleet(RULESET_V1, fleet)).toThrow(
      expect.objectContaining({ code: 'INVALID_FLEET' }),
    );
  });
});

describe('randomFleet', () => {
  it('always produces a valid fleet using every allowed shape over many seeds', () => {
    const shapesSeen = new Set<string>();
    for (let seed = 1; seed <= 300; seed++) {
      const ships = randomFleet(RULESET_V1, seededRandom(seed));
      expect(() => validateFleet(RULESET_V1, ships)).not.toThrow();
      for (const ship of ships) shapesSeen.add(ship.shape);
    }
    expect([...shapesSeen].sort()).toEqual(['I1', 'I2', 'I3', 'I4', 'L3', 'L4', 'O4']);
  });
});
