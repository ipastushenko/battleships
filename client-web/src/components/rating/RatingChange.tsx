import styles from './rating.module.css';

interface RatingChangeProps {
  label: string;
  before: number;
  after: number;
}

/** "You: 1000 → 1018 (+18)" */
export function RatingChange({ label, before, after }: RatingChangeProps) {
  const delta = after - before;
  const sign = delta > 0 ? '+' : delta < 0 ? '−' : '±';
  const tone = delta > 0 ? styles.up : delta < 0 ? styles.down : '';
  return (
    <span className={styles.change}>
      {label}: {before} → <strong>{after}</strong>{' '}
      <span className={tone}>
        ({sign}
        {Math.abs(delta)})
      </span>
    </span>
  );
}
