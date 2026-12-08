const FIRST_COLUMN_CODE = 'A'.charCodeAt(0);

/** Human-readable cell name: column letter + 1-based row, e.g. {x: 1, y: 4} → "B5". */
export function coordLabel(x: number, y: number): string {
  return `${String.fromCharCode(FIRST_COLUMN_CODE + x)}${String(y + 1)}`;
}
