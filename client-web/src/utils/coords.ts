const COLUMN_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** Column label for a 0-based column index: 0 → "A". */
export function columnLabel(x: number): string {
  return COLUMN_LETTERS[x] ?? String(x + 1);
}

/** Row label for a 0-based row index: 0 → "1". */
export function rowLabel(y: number): string {
  return String(y + 1);
}

/** Human-readable coordinate: (1, 4) → "B5". */
export function coordLabel(x: number, y: number): string {
  return `${columnLabel(x)}${rowLabel(y)}`;
}
