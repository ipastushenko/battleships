import { orient } from '@/game/orientations';
import type { Coord } from '@/models/coord.model';

import styles from './placement.module.css';

/** A small drawing of a ship shape. */
export function ShapeIcon({ cells }: { cells: readonly Coord[] }) {
  const shown = orient(cells, 0, false);
  const width = Math.max(...shown.map((c) => c.x)) + 1;
  const height = Math.max(...shown.map((c) => c.y)) + 1;
  return (
    <span
      className={styles.icon}
      style={{
        gridTemplateColumns: `repeat(${width}, 10px)`,
        gridTemplateRows: `repeat(${height}, 10px)`,
      }}
      aria-hidden="true"
    >
      {shown.map((c) => (
        <span key={`${c.x},${c.y}`} style={{ gridColumn: c.x + 1, gridRow: c.y + 1 }} />
      ))}
    </span>
  );
}
