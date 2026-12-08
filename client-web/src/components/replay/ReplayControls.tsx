import { Button } from '@/components/common/Button';

import styles from './replay-controls.module.css';

interface ReplayControlsProps {
  step: number;
  total: number;
  playing: boolean;
  onFirst: () => void;
  onBack: () => void;
  onForward: () => void;
  onLast: () => void;
  onTogglePlay: () => void;
}

/** |◀  ◀  move N/M  ▶  ▶|  plus play/pause. */
export function ReplayControls(props: ReplayControlsProps) {
  const { step, total } = props;
  return (
    <div className={styles.controls} role="group" aria-label="Replay">
      <Button aria-label="First move" onClick={props.onFirst} disabled={step === 0}>
        |◀
      </Button>
      <Button aria-label="Previous move" onClick={props.onBack} disabled={step === 0}>
        ◀
      </Button>
      <span className={styles.position} aria-live="polite">
        Move {step} / {total}
      </span>
      <Button aria-label="Next move" onClick={props.onForward} disabled={step >= total}>
        ▶
      </Button>
      <Button aria-label="Last move" onClick={props.onLast} disabled={step >= total}>
        ▶|
      </Button>
      <Button variant="primary" onClick={props.onTogglePlay} disabled={total === 0}>
        {props.playing ? 'Pause' : 'Play'}
      </Button>
    </div>
  );
}
