import type { Leaderboard } from '@/models/leaderboard.model';

import styles from './leaderboard.module.css';

/** Ranked players; your own row highlighted, or shown below when you're not in the list. */
export function LeaderboardTable({ board }: { board: Leaderboard }) {
  if (board.top.length === 0) {
    return <p className={styles.muted}>No ranked games yet. Play one to be the first!</p>;
  }
  const meListed = board.top.some((row) => row.you);
  return (
    <table className={styles.table}>
      <thead>
        <tr>
          <th scope="col">#</th>
          <th scope="col">Player</th>
          <th scope="col">Rating</th>
          <th scope="col">Games</th>
          <th scope="col">Wins</th>
        </tr>
      </thead>
      <tbody>
        {board.top.map((row) => (
          <tr
            key={`${String(row.rank)}-${row.nickname}-${String(row.games)}`}
            className={row.you ? styles.you : undefined}
            aria-current={row.you ? 'true' : undefined}
          >
            <td>{row.rank}</td>
            <td>
              {row.nickname}
              {row.you && ' (you)'}
            </td>
            <td>{row.rating}</td>
            <td>{row.games}</td>
            <td>{row.winRate}%</td>
          </tr>
        ))}
      </tbody>
      {board.me && !meListed && (
        <tfoot>
          <tr className={styles.you} aria-current="true">
            <td>{board.me.rank}</td>
            <td>You</td>
            <td>{board.me.rating}</td>
            <td>{board.me.games}</td>
            <td>{board.me.winRate}%</td>
          </tr>
        </tfoot>
      )}
    </table>
  );
}
