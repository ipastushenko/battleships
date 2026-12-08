import type { Coord } from '@/models/coord.model';

/** Shifts cells so the smallest x and y are 0, sorted row by row. */
export function normalise(cells: readonly Coord[]): Coord[] {
  const minX = Math.min(...cells.map((c) => c.x));
  const minY = Math.min(...cells.map((c) => c.y));
  return cells
    .map((c) => ({ x: c.x - minX, y: c.y - minY }))
    .sort((a, b) => a.y - b.y || a.x - b.x);
}

/** Quarter turn clockwise. */
export function rotate(cells: readonly Coord[]): Coord[] {
  return normalise(cells.map(({ x, y }) => ({ x: -y, y: x })));
}

/** Left-right mirror. */
export function mirror(cells: readonly Coord[]): Coord[] {
  return normalise(cells.map(({ x, y }) => ({ x: -x, y })));
}

/** Base cells turned `rotation` quarter turns, mirrored first if asked. */
export function orient(base: readonly Coord[], rotation: number, mirrored: boolean): Coord[] {
  let cells = normalise(mirrored ? mirror(base) : base);
  for (let i = 0; i < rotation % 4; i++) cells = rotate(cells);
  return cells;
}

export function coordKey({ x, y }: Coord): string {
  return `${String(x)},${String(y)}`;
}
