import { Button } from '@/components/common/Button';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { LeaderboardTable } from '@/components/leaderboard/LeaderboardTable';
import { useLeaderboard } from '@/hooks/useLeaderboard';
import { useSessionPlayer } from '@/hooks/useSession';

import styles from './leaderboard-page.module.css';

/** /leaderboard — accounts ranked by rating (only those with rated games). */
export function LeaderboardPage() {
  const player = useSessionPlayer();
  const { state, reload } = useLeaderboard();
  return (
    <main className={styles.page}>
      <div className={styles.header}>
        <h1>Leaderboard</h1>
        <Button onClick={reload} disabled={state.kind === 'loading'}>
          Refresh
        </Button>
      </div>
      {player.kind === 'guest' && (
        <p className={styles.muted}>Sign in and play ranked matches to get on the board.</p>
      )}
      {state.kind === 'loading' && <p>Loading…</p>}
      {state.kind === 'error' && <ErrorMessage message={state.message} />}
      {state.kind === 'ready' && <LeaderboardTable board={state.board} />}
    </main>
  );
}
