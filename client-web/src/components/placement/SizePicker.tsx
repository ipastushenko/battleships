import type { Rules } from '@/models/rules.model';

import styles from './placement.module.css';

interface SizePickerProps {
  rules: Rules;
  remaining: ReadonlyMap<number, number>;
  selectedSize: number | null;
  onSelect: (size: number) => void;
}

/** Step 1: which ship size to place next, with how many are left. */
export function SizePicker({ rules, remaining, selectedSize, onSelect }: SizePickerProps) {
  return (
    <fieldset className={styles.picker}>
      <legend>1. Ship size</legend>
      {rules.fleet.map((entry) => {
        const left = remaining.get(entry.size) ?? 0;
        return (
          <button
            key={entry.size}
            type="button"
            className={entry.size === selectedSize ? styles.chosen : styles.option}
            aria-pressed={entry.size === selectedSize}
            disabled={left <= 0}
            onClick={() => {
              onSelect(entry.size);
            }}
          >
            {entry.size} {entry.size === 1 ? 'cell' : 'cells'} ×{left}
          </button>
        );
      })}
    </fieldset>
  );
}
