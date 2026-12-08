import type { Coord } from '../models/coord.model.js';
import type { ShapeId } from '../models/ship.model.js';

interface ShapeDefinition {
  /** Cells of the shape in its base orientation. */
  cells: readonly Coord[];
  /** Whether the mirrored shape counts as the same ship (only matters for asymmetric shapes). */
  allowMirror: boolean;
}

/**
 * Every shape ever used by any rules version. Rulesets only reference ids, so a shape
 * means the same thing in every version. Never change an existing entry; add new ids instead.
 */
const SHAPES: Readonly<Record<ShapeId, ShapeDefinition>> = {
  I1: { cells: [{ x: 0, y: 0 }], allowMirror: false },
  I2: {
    cells: [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ],
    allowMirror: false,
  },
  I3: {
    cells: [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
    ],
    allowMirror: false,
  },
  L3: {
    cells: [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
    ],
    allowMirror: false,
  },
  I4: {
    cells: [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
      { x: 3, y: 0 },
    ],
    allowMirror: false,
  },
  O4: {
    cells: [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
      { x: 1, y: 1 },
    ],
    allowMirror: false,
  },
  L4: {
    cells: [
      { x: 0, y: 0 },
      { x: 0, y: 1 },
      { x: 0, y: 2 },
      { x: 1, y: 2 },
    ],
    allowMirror: true,
  },
};

export const ALL_SHAPE_IDS = Object.keys(SHAPES) as ShapeId[];

/** Shifts cells so the minimum x and y are 0, and sorts them (row-major). */
export function normaliseCells(cells: readonly Coord[]): Coord[] {
  const minX = Math.min(...cells.map((c) => c.x));
  const minY = Math.min(...cells.map((c) => c.y));
  return cells
    .map((c) => ({ x: c.x - minX, y: c.y - minY }))
    .sort((a, b) => a.y - b.y || a.x - b.x);
}

function cellsKey(cells: readonly Coord[]): string {
  return normaliseCells(cells)
    .map((c) => `${c.x},${c.y}`)
    .join(';');
}

/** 90° clockwise rotation. */
function rotate(cells: readonly Coord[]): Coord[] {
  return cells.map(({ x, y }) => ({ x: -y, y: x }));
}

function mirror(cells: readonly Coord[]): Coord[] {
  return cells.map(({ x, y }) => ({ x: -x, y }));
}

function computeOrientations(definition: ShapeDefinition): Coord[][] {
  const bases = definition.allowMirror
    ? [definition.cells, mirror(definition.cells)]
    : [definition.cells];
  const unique = new Map<string, Coord[]>();
  for (const base of bases) {
    let current: readonly Coord[] = base;
    for (let turn = 0; turn < 4; turn++) {
      const normalised = normaliseCells(current);
      unique.set(cellsKey(normalised), normalised);
      current = rotate(current);
    }
  }
  return [...unique.values()];
}

const ORIENTATIONS = new Map<ShapeId, Coord[][]>(
  ALL_SHAPE_IDS.map((id) => [id, computeOrientations(SHAPES[id])]),
);
const ORIENTATION_KEYS = new Map<ShapeId, Set<string>>(
  ALL_SHAPE_IDS.map((id) => [id, new Set((ORIENTATIONS.get(id) ?? []).map(cellsKey))]),
);

/** Base cells of a shape (normalised). */
export function shapeCells(shape: ShapeId): Coord[] {
  return normaliseCells(SHAPES[shape].cells);
}

/** Whether players may mirror (flip) the shape, not only rotate it. */
export function shapeAllowsMirror(shape: ShapeId): boolean {
  return SHAPES[shape].allowMirror;
}

export function shapeSize(shape: ShapeId): number {
  return SHAPES[shape].cells.length;
}

/** All distinct orientations of a shape (rotations, plus mirror if allowed), normalised. */
export function shapeOrientations(shape: ShapeId): readonly Coord[][] {
  return ORIENTATIONS.get(shape) ?? [];
}

/** Whether `cells` form `shape` in any allowed orientation (position-independent). */
export function cellsMatchShape(cells: readonly Coord[], shape: ShapeId): boolean {
  if (cells.length !== shapeSize(shape)) return false;
  return ORIENTATION_KEYS.get(shape)?.has(cellsKey(cells)) ?? false;
}
