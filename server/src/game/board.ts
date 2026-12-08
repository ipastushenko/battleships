import { AppError } from '../errors/app-error.js';
import { ErrorCode } from '../errors/error-codes.js';
import type { Coord } from '../models/coord.model.js';
import type { SeatState } from '../models/game.model.js';
import type { Ship, ShipPlacement, ShapeId } from '../models/ship.model.js';

import { coordKey, inBounds, outline } from './coords.js';
import { pick, randomInt, type Random } from './random.js';
import type { Ruleset } from './rules/index.js';
import { cellsMatchShape, shapeOrientations } from './shape-catalogue.js';

const MAX_PLACEMENT_TRIES_PER_SHIP = 200;
const MAX_FLEET_RESTARTS = 200;

function invalidFleet(message: string): AppError {
  return new AppError(ErrorCode.INVALID_FLEET, message);
}

/** Cells a ship forbids for other ships: its own cells plus its outline per the touch rule. */
function exclusionZone(cells: readonly Coord[], ruleset: Ruleset): Coord[] {
  return [...cells, ...outline(cells, ruleset.boardSize, ruleset.noTouch)];
}

/**
 * Validates a submitted fleet against the ruleset and assigns ship ids.
 * Throws INVALID_FLEET with a human-readable reason.
 */
export function validateFleet(ruleset: Ruleset, placements: readonly ShipPlacement[]): Ship[] {
  const expectedCount = ruleset.fleet.reduce((sum, entry) => sum + entry.count, 0);
  if (placements.length !== expectedCount) {
    throw invalidFleet(`The fleet must have ${expectedCount} ships`);
  }

  const countBySize = new Map<number, number>();
  for (const placement of placements) {
    const { shape, cells } = placement;
    const entry = ruleset.fleet.find((e) => e.size === cells.length);
    if (!entry?.shapes.includes(shape)) {
      throw invalidFleet(`Shape ${shape} with ${cells.length} cells is not allowed`);
    }
    if (!cells.every((cell) => inBounds(cell, ruleset.boardSize))) {
      throw invalidFleet('A ship is outside the board');
    }
    if (new Set(cells.map(coordKey)).size !== cells.length) {
      throw invalidFleet('A ship uses the same cell twice');
    }
    if (!cellsMatchShape(cells, shape)) {
      throw invalidFleet(`A ship does not have the shape ${shape}`);
    }
    countBySize.set(cells.length, (countBySize.get(cells.length) ?? 0) + 1);
  }

  for (const entry of ruleset.fleet) {
    if ((countBySize.get(entry.size) ?? 0) !== entry.count) {
      throw invalidFleet(`The fleet must have ${entry.count} ships of ${entry.size} cells`);
    }
  }

  const occupied = new Set<string>();
  const forbidden = new Set<string>();
  for (const { cells } of placements) {
    for (const cell of cells) {
      const key = coordKey(cell);
      if (occupied.has(key)) throw invalidFleet('Ships overlap');
      if (forbidden.has(key)) throw invalidFleet('Ships must not touch each other');
    }
    for (const cell of cells) occupied.add(coordKey(cell));
    for (const cell of exclusionZone(cells, ruleset)) forbidden.add(coordKey(cell));
  }

  return placements.map((placement, index) => ({
    id: `s${index + 1}`,
    shape: placement.shape,
    cells: placement.cells.map(({ x, y }) => ({ x, y })),
  }));
}

/** Generates a valid random fleet: biggest ships first, random allowed shapes and orientations. */
export function randomFleet(ruleset: Ruleset, random: Random): Ship[] {
  const sizes = ruleset.fleet
    .flatMap((entry) => Array.from({ length: entry.count }, () => entry))
    .sort((a, b) => b.size - a.size);

  for (let restart = 0; restart < MAX_FLEET_RESTARTS; restart++) {
    const forbidden = new Set<string>();
    const placements: ShipPlacement[] = [];
    for (const entry of sizes) {
      const placement = tryPlaceShip(ruleset, entry.shapes, forbidden, random);
      if (!placement) break;
      placements.push(placement);
      for (const cell of exclusionZone(placement.cells, ruleset)) forbidden.add(coordKey(cell));
    }
    if (placements.length === sizes.length) return validateFleet(ruleset, placements);
  }
  throw new Error('Could not generate a random fleet');
}

function tryPlaceShip(
  ruleset: Ruleset,
  shapes: readonly ShapeId[],
  forbidden: ReadonlySet<string>,
  random: Random,
): ShipPlacement | null {
  for (let attempt = 0; attempt < MAX_PLACEMENT_TRIES_PER_SHIP; attempt++) {
    const shape = pick(random, shapes);
    const orientation = pick(random, shapeOrientations(shape));
    const width = Math.max(...orientation.map((c) => c.x)) + 1;
    const height = Math.max(...orientation.map((c) => c.y)) + 1;
    const dx = randomInt(random, ruleset.boardSize - width + 1);
    const dy = randomInt(random, ruleset.boardSize - height + 1);
    const cells = orientation.map((c) => ({ x: c.x + dx, y: c.y + dy }));
    if (cells.every((cell) => !forbidden.has(coordKey(cell)))) return { shape, cells };
  }
  return null;
}

/** Whether every cell of the ship has been hit. */
export function isShipSunk(ship: Ship, shotsReceived: SeatState['shotsReceived']): boolean {
  const hits = new Set(shotsReceived.filter((s) => s.result !== 'miss').map(coordKey));
  return ship.cells.every((cell) => hits.has(coordKey(cell)));
}

export function sunkShips(seat: SeatState): Ship[] {
  return seat.ships.filter((ship) => isShipSunk(ship, seat.shotsReceived));
}

/** Cells around sunk ships that are marked automatically (and can't be shot). */
export function autoMarkedCells(ruleset: Ruleset, seat: SeatState): Coord[] {
  if (!ruleset.autoMarkAroundSunk) return [];
  const shot = new Set(seat.shotsReceived.map(coordKey));
  const marked = new Map<string, Coord>();
  for (const ship of sunkShips(seat)) {
    for (const cell of outline(ship.cells, ruleset.boardSize, ruleset.noTouch)) {
      const key = coordKey(cell);
      if (!shot.has(key)) marked.set(key, cell);
    }
  }
  return [...marked.values()];
}
