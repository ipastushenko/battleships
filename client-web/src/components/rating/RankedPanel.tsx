import { Button } from '@/components/common/Button';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import type { RankedState } from '@/models/ranked.model';

import styles from './rating.module.css';

interface RankedPanelProps {
  isAccount: boolean;
  rating: number | null;
  state: RankedState;
  disabled: boolean;
  pending: boolean;
  error: string | null;
  onStart: () => void;
  onCancel: () => void;
}

function formatWait(sec: number): string {
  return `${String(Math.floor(sec / 60))}:${String(sec % 60).padStart(2, '0')}`;
}

/** "Ranked match": search for an opponent of similar rating. Accounts only. */
export function RankedPanel(props: RankedPanelProps) {
  if (!props.isAccount) {
    return (
      <p className={styles.note}>Sign in (top right) to play ranked matches and get a rating.</p>
    );
  }
  const { state } = props;
  if (state.phase === 'searching') {
    const { waitingSec, window } = state.status;
    return (
      <div className={styles.row} role="status">
        <span>
          Searching… {formatWait(waitingSec)} ·{' '}
          {window === null
            ? 'any rating'
            : `rating ${String(props.rating ?? '')} ± ${String(window)}`}
        </span>
        <Button onClick={props.onCancel}>Cancel</Button>
      </div>
    );
  }
  return (
    <>
      <div className={styles.row}>
        <Button
          variant="primary"
          disabled={props.disabled || props.pending}
          onClick={props.onStart}
        >
          Find ranked match
        </Button>
        <span className={styles.note}>
          Rated games have a clock: 2 min to place, 1 min per shot.
        </span>
      </div>
      <ErrorMessage message={props.error} />
    </>
  );
}
