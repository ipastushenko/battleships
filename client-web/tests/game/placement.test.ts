import { describe, expect, it } from 'vitest';

import { coordKey, orient } from '@/game/orientations';
import {
  canPlace,
  isFleetComplete,
  poseCells,
  remainingBySize,
  toPlacements,
  type DraftShip,
} from '@/game/placement';
import { randomFleet } from '@/game/random-fleet';

import { RULES_V1 } from '../fixtures/rules';

function ship(
  id: string,
  shape: string,
  x: number,
  y: number,
  rotation = 0,
  mirrored = false,
): DraftShip {
  return { id, shape, rotation, mirrored, anchor: { x, y } };
}

const keys = (cells: { x: number; y: number }[]): string[] => cells.map(coordKey).sort();

describe('orientations', () => {
  it('rotates a shape back to itself after four quarter turns', () => {
    const l4 = RULES_V1.shapes.L4?.cells ?? [];
    expect(orient(l4, 4, false)).toEqual(orient(l4, 0, false));
    expect(orient(l4, 1, false)).not.toEqual(orient(l4, 0, false));
  });

  it('gives L4 eight distinct positions with mirroring', () => {
    const l4 = RULES_V1.shapes.L4?.cells ?? [];
    const all = new Set<string>();
    for (const mirrored of [false, true]) {
      for (let r = 0; r < 4; r++) all.add(keys(orient(l4, r, mirrored)).join(';'));
    }
    expect(all.size).toBe(8);
  });
});

describe('placement rules', () => {
  it('places a ship at its anchor', () => {
    expect(keys(poseCells(RULES_V1, ship('a', 'I3', 2, 5, 1)))).toEqual(['2,5', '2,6', '2,7']);
  });

  it('rejects ships off the board, overlapping, or touching (even at a corner)', () => {
    const fleet = [ship('a', 'O4', 0, 0)];
    expect(canPlace(RULES_V1, [], ship('b', 'I4', 7, 0))).toBe(false); // sticks out
    expect(canPlace(RULES_V1, fleet, ship('b', 'I1', 1, 1))).toBe(false); // overlap
    expect(canPlace(RULES_V1, fleet, ship('b', 'I1', 2, 2))).toBe(false); // corner touch
    expect(canPlace(RULES_V1, fleet, ship('b', 'I1', 3, 0))).toBe(true);
    // a ship being moved does not block itself
    expect(canPlace(RULES_V1, fleet, ship('a', 'O4', 1, 0), 'a')).toBe(true);
  });

  it('counts remaining ships per size and completes the fleet', () => {
    const draft = [ship('a', 'L4', 0, 0), ship('b', 'L3', 5, 0)];
    const remaining = remainingBySize(RULES_V1, draft);
    expect(remaining.get(4)).toBe(0);
    expect(remaining.get(3)).toBe(1);
    expect(isFleetComplete(RULES_V1, draft)).toBe(false);
  });

  it('builds a random legal fleet that matches the rules', () => {
    let n = 0;
    const fleet = randomFleet(RULES_V1, () => `s${String(n++)}`);
    expect(isFleetComplete(RULES_V1, fleet)).toBe(true);
    for (const s of fleet) {
      const others = fleet.filter((o) => o.id !== s.id);
      expect(canPlace(RULES_V1, others, s)).toBe(true);
    }
    expect(toPlacements(RULES_V1, fleet).flatMap((p) => p.cells)).toHaveLength(20);
  });
});
