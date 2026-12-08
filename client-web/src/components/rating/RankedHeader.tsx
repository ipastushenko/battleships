import { useCountdown } from '@/hooks/useCountdown';
import type { GameView } from '@/models/game.model';
import { opponentName } from '@/utils/labels';

import styles from './rating.module.css';

const WARN_MS = 10_000;

function formatClock(ms: number): string {
  const sec = Math.ceil(ms / 1000);
  return `${String(Math.floor(sec / 60))}:${String(sec % 60).padStart(2, '0')}`;
}

function clockLabel(game: GameView): string {
  if (game.status === 'placement') return game.you.ready ? 'Opponent placing' : 'Place your fleet';
  return game.turn === 'you' ? 'Your move' : `${opponentName(game)}'s move`;
}

/** "Ranked · Alice (1000) vs Bob (1040) · Your move 0:42" above a rated game in progress. */
export function RankedHeader({ game }: { game: GameView }) {
  const msLeft = useCountdown(game.clock?.msLeft ?? null, game);
  const show = (nickname: string, rating: number | null) =>
    rating === null ? nickname : `${nickname} (${String(rating)})`;
  const urgent = msLeft !== null && msLeft <= WARN_MS;
  return (
    <p className={styles.info}>
      <span className={styles.ranked}>Ranked</span> {show(game.you.nickname, game.you.rating)} vs{' '}
      {show(opponentName(game), game.opponent.rating)}
      {msLeft !== null && (
        <>
          {' · '}
          <span className={urgent ? styles.urgent : styles.clock} role="timer">
            {clockLabel(game)} {formatClock(msLeft)}
          </span>
        </>
      )}
    </p>
  );
}
