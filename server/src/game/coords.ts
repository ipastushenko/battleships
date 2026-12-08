import type { Coord } from '../models/coord.model.js';

/** Stable string key for sets and maps: "x,y". */
export function coordKey({ x, y }: Coord): string {
  return `${x},${y}`;
}

export function inBounds({ x, y }: Coord, boardSize: number): boolean {
  return (
    Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < boardSize && y < boardSize
  );
}

const SIDE_OFFSETS: readonly Coord[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

const ALL_OFFSETS: readonly Coord[] = [
  ...SIDE_OFFSETS,
  { x: 1, y: 1 },
  { x: 1, y: -1 },
  { x: -1, y: 1 },
  { x: -1, y: -1 },
];

/** Cells sharing a side (4-neighbourhood), inside the board. */
export function sideNeighbours(cell: Coord, boardSize: number): Coord[] {
  return SIDE_OFFSETS.map((d) => ({ x: cell.x + d.x, y: cell.y + d.y })).filter((c) =>
    inBounds(c, boardSize),
  );
}

/** Cells sharing a side or a corner (8-neighbourhood), inside the board. */
export function allNeighbours(cell: Coord, boardSize: number): Coord[] {
  return ALL_OFFSETS.map((d) => ({ x: cell.x + d.x, y: cell.y + d.y })).filter((c) =>
    inBounds(c, boardSize),
  );
}

/** Cells around a group of cells (excluding the group itself). */
export function outline(
  cells: readonly Coord[],
  boardSize: number,
  touching: 'sides' | 'sides-and-corners',
): Coord[] {
  const own = new Set(cells.map(coordKey));
  const result = new Map<string, Coord>();
  for (const cell of cells) {
    const around =
      touching === 'sides' ? sideNeighbours(cell, boardSize) : allNeighbours(cell, boardSize);
    for (const neighbour of around) {
      const key = coordKey(neighbour);
      if (!own.has(key)) result.set(key, neighbour);
    }
  }
  return [...result.values()];
}
