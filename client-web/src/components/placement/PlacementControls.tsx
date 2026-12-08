import { Button } from '@/components/common/Button';

import styles from './placement.module.css';

interface PlacementControlsProps {
  canRotate: boolean;
  canFlip: boolean;
  canRemove: boolean;
  canClear: boolean;
  canConfirm: boolean;
  pending: boolean;
  onRotate: () => void;
  onFlip: () => void;
  onRemove: () => void;
  onRandom: () => void;
  onClear: () => void;
  onConfirm: () => void;
}

/** Rotate (R) / Flip (F) / Remove, Random, Clear and Ready. */
export function PlacementControls(props: PlacementControlsProps) {
  return (
    <div className={styles.controls}>
      <div className={styles.controlGroup}>
        <Button onClick={props.onRotate} disabled={!props.canRotate} aria-keyshortcuts="R">
          Rotate (R)
        </Button>
        <Button onClick={props.onFlip} disabled={!props.canFlip} aria-keyshortcuts="F">
          Flip (F)
        </Button>
        <Button onClick={props.onRemove} disabled={!props.canRemove} variant="danger">
          Remove
        </Button>
      </div>
      <div className={styles.controlGroup}>
        <Button onClick={props.onRandom}>Random</Button>
        <Button onClick={props.onClear} disabled={!props.canClear}>
          Clear
        </Button>
        <Button
          variant="primary"
          onClick={props.onConfirm}
          disabled={!props.canConfirm || props.pending}
        >
          Ready
        </Button>
      </div>
    </div>
  );
}
