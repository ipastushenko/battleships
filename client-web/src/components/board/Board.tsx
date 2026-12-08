import { Fragment } from 'react';

import type { CellKind, CellMap } from '@/game/board-view';
import { coordKey } from '@/game/orientations';
import type { Coord } from '@/models/coord.model';
import { columnLabel, coordLabel, rowLabel } from '@/utils/coords';

import styles from './board.module.css';

export interface BoardPreview {
  cells: readonly Coord[];
  valid: boolean;
}

interface BoardProps {
  title: string;
  /** Board width/height in cells; comes from the game's rules. */
  size: number;
  cells?: CellMap;
  /** Ship being placed: green when it fits, red when it doesn't. */
  preview?: BoardPreview | null;
  /** Cells drawn as selected (a placed ship picked for rotating/removing). */
  selected?: readonly Coord[];
  /** Latest shot on this board. */
  highlight?: Coord | null;
  /** Makes cells clickable; `canClick` narrows which ones. */
  onCellClick?: (cell: Coord) => void;
  canClick?: (cell: Coord) => boolean;
  onCellHover?: (cell: Coord | null) => void;
}

const KIND_LABEL: Record<CellKind, string> = {
  water: '',
  ship: 'ship',
  hit: 'hit',
  sunk: 'sunk',
  miss: 'miss',
  marked: 'empty',
};

/** A square board with column letters and row numbers. */
export function Board(props: BoardProps) {
  const { title, size, cells, preview, selected, highlight, onCellClick, canClick, onCellHover } =
    props;
  const indexes = Array.from({ length: size }, (_, i) => i);
  const previewKeys = new Set(preview?.cells.map(coordKey));
  const selectedKeys = new Set(selected?.map(coordKey));
  const highlightKey = highlight ? coordKey(highlight) : null;

  function cellClass(cell: Coord, kind: CellKind): string {
    const key = coordKey(cell);
    const classes = [styles.cell, styles[kind]];
    if (previewKeys.has(key)) classes.push(preview?.valid ? styles.previewOk : styles.previewBad);
    if (selectedKeys.has(key)) classes.push(styles.selected);
    if (key === highlightKey) classes.push(styles.last);
    return classes.join(' ');
  }

  return (
    <section className={styles.board} aria-label={title}>
      <h2 className={styles.title}>{title}</h2>
      <div
        className={styles.grid}
        style={{ gridTemplateColumns: `var(--label-size) repeat(${size}, var(--cell-size))` }}
        role="grid"
      >
        <div className={styles.label} aria-hidden="true" />
        {indexes.map((x) => (
          <div key={`col-${x}`} className={styles.label} role="columnheader">
            {columnLabel(x)}
          </div>
        ))}
        {indexes.map((y) => (
          <Fragment key={`row-${y}`}>
            <div className={styles.label} role="rowheader">
              {rowLabel(y)}
            </div>
            {indexes.map((x) => {
              const cell = { x, y };
              const kind = cells?.get(coordKey(cell)) ?? 'water';
              const name = coordLabel(x, y);
              const clickable = onCellClick !== undefined && (canClick?.(cell) ?? true);
              return (
                <div key={x} className={cellClass(cell, kind)} role="gridcell" aria-label={name}>
                  {onCellClick && (
                    <button
                      type="button"
                      className={styles.hitArea}
                      aria-label={KIND_LABEL[kind] ? `${name} ${KIND_LABEL[kind]}` : name}
                      disabled={!clickable}
                      onClick={() => {
                        onCellClick(cell);
                      }}
                      onFocus={() => onCellHover?.(cell)}
                      onMouseEnter={() => onCellHover?.(cell)}
                      onMouseLeave={() => onCellHover?.(null)}
                    />
                  )}
                </div>
              );
            })}
          </Fragment>
        ))}
      </div>
    </section>
  );
}
