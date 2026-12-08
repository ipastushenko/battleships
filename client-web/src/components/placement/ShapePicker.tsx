import type { Rules, ShapeId } from '@/models/rules.model';
import { shapeName } from '@/utils/labels';

import styles from './placement.module.css';
import { ShapeIcon } from './ShapeIcon';

interface ShapePickerProps {
  rules: Rules;
  shapes: readonly ShapeId[];
  selectedShape: ShapeId | null;
  onSelect: (shape: ShapeId) => void;
}

/** Step 2: the form of the ship (only shown when the size has more than one). */
export function ShapePicker({ rules, shapes, selectedShape, onSelect }: ShapePickerProps) {
  return (
    <fieldset className={styles.picker}>
      <legend>2. Form</legend>
      {shapes.map((shape) => (
        <button
          key={shape}
          type="button"
          className={shape === selectedShape ? styles.chosen : styles.option}
          aria-pressed={shape === selectedShape}
          onClick={() => {
            onSelect(shape);
          }}
        >
          <ShapeIcon cells={rules.shapes[shape]?.cells ?? []} />
          {shapeName(shape)}
        </button>
      ))}
    </fieldset>
  );
}
