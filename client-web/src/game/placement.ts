import type { Coord } from '@/models/coord.model';
import type { Rules, ShapeId } from '@/models/rules.model';

import { coordKey, orient } from './orientations';

/** A ship placed on the board but not confirmed yet. */
export interface DraftShip {
  id: string;
  shape: ShapeId;
  /** Quarter turns 0–3. */
  rotation: number;
  mirrored: boolean;
  /** Top-left corner of the ship's bounding box. */
  anchor: Coord;
}

export interface ShipPose {
  shape: ShapeId;
  rotation: number;
  mirrored: boolean;
  anchor: Coord;
}

/** Board cells a ship covers. */
export function poseCells(rules: Rules, pose: ShipPose): Coord[] {
  const base = rules.shapes[pose.shape]?.cells ?? [];
  return orient(base, pose.rotation, pose.mirrored).map((c) => ({
    x: c.x + pose.anchor.x,
    y: c.y + pose.anchor.y,
  }));
}

export function shapeSize(rules: Rules, shape: ShapeId): number {
  return rules.shapes[shape]?.cells.length ?? 0;
}

/** Cells next to `cell` that ships may not occupy (sides, plus corners if the rules say so). */
export function neighbours(rules: Rules, cell: Coord): Coord[] {
  const result: Coord[] = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const diagonal = dx !== 0 && dy !== 0;
      if ((dx === 0 && dy === 0) || (diagonal && rules.noTouch === 'sides')) continue;
      result.push({ x: cell.x + dx, y: cell.y + dy });
    }
  }
  return result;
}

/** Cells taken by other ships plus the gap that must stay around them. */
export function blockedCells(
  rules: Rules,
  ships: readonly DraftShip[],
  except?: string,
): Set<string> {
  const blocked = new Set<string>();
  for (const ship of ships) {
    if (ship.id === except) continue;
    for (const cell of poseCells(rules, ship)) {
      blocked.add(coordKey(cell));
      for (const n of neighbours(rules, cell)) blocked.add(coordKey(n));
    }
  }
  return blocked;
}

/** Whether a ship fits: on the board, not on or next to other ships. */
export function canPlace(
  rules: Rules,
  ships: readonly DraftShip[],
  pose: ShipPose,
  ignoreShipId?: string,
): boolean {
  const blocked = blockedCells(rules, ships, ignoreShipId);
  return poseCells(rules, pose).every(
    (c) =>
      c.x >= 0 &&
      c.y >= 0 &&
      c.x < rules.boardSize &&
      c.y < rules.boardSize &&
      !blocked.has(coordKey(c)),
  );
}

/** How many ships of each size still need placing. */
export function remainingBySize(rules: Rules, ships: readonly DraftShip[]): Map<number, number> {
  const remaining = new Map(rules.fleet.map((entry) => [entry.size, entry.count]));
  for (const ship of ships) {
    const size = shapeSize(rules, ship.shape);
    remaining.set(size, (remaining.get(size) ?? 0) - 1);
  }
  return remaining;
}

export function isFleetComplete(rules: Rules, ships: readonly DraftShip[]): boolean {
  return [...remainingBySize(rules, ships).values()].every((left) => left === 0);
}

/** The draft as the server expects it. */
export function toPlacements(
  rules: Rules,
  ships: readonly DraftShip[],
): { shape: ShapeId; cells: Coord[] }[] {
  return ships.map((ship) => ({ shape: ship.shape, cells: poseCells(rules, ship) }));
}

/** Clamps an anchor so the ship's bounding box stays on the board (for keyboard/tap placing). */
export function clampAnchor(rules: Rules, pose: ShipPose): Coord {
  const cells = poseCells(rules, { ...pose, anchor: { x: 0, y: 0 } });
  const width = Math.max(...cells.map((c) => c.x)) + 1;
  const height = Math.max(...cells.map((c) => c.y)) + 1;
  return {
    x: Math.max(0, Math.min(pose.anchor.x, rules.boardSize - width)),
    y: Math.max(0, Math.min(pose.anchor.y, rules.boardSize - height)),
  };
}
