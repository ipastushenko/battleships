import type { Rules } from '@/models/rules.model';

import { canPlace, type DraftShip } from './placement';

const ATTEMPTS_PER_SHIP = 300;
const FLEET_ATTEMPTS = 100;

function pick<T>(items: readonly T[], random: () => number): T | undefined {
  return items[Math.floor(random() * items.length)];
}

function tryFleet(rules: Rules, random: () => number, newId: () => string): DraftShip[] | null {
  const ships: DraftShip[] = [];
  // biggest ships first: they are the hardest to fit
  const entries = [...rules.fleet].sort((a, b) => b.size - a.size);
  for (const entry of entries) {
    for (let n = 0; n < entry.count; n++) {
      let placed = false;
      for (let attempt = 0; attempt < ATTEMPTS_PER_SHIP && !placed; attempt++) {
        const shape = pick(entry.shapes, random);
        if (!shape) return null;
        const ship: DraftShip = {
          id: newId(),
          shape,
          rotation: Math.floor(random() * 4),
          mirrored: (rules.shapes[shape]?.allowMirror ?? false) && random() < 0.5,
          anchor: {
            x: Math.floor(random() * rules.boardSize),
            y: Math.floor(random() * rules.boardSize),
          },
        };
        if (canPlace(rules, ships, ship)) {
          ships.push(ship);
          placed = true;
        }
      }
      if (!placed) return null;
    }
  }
  return ships;
}

/** A complete legal fleet with random shapes, rotations and positions. */
export function randomFleet(
  rules: Rules,
  newId: () => string,
  random: () => number = Math.random,
): DraftShip[] {
  for (let attempt = 0; attempt < FLEET_ATTEMPTS; attempt++) {
    const fleet = tryFleet(rules, random, newId);
    if (fleet) return fleet;
  }
  throw new Error('Could not place a random fleet');
}
