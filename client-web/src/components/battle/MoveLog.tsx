import type { GameView, Move } from '@/models/game.model';
import { opponentName } from '@/utils/labels';

import styles from './battle.module.css';

const RESULT_TEXT: Record<Move['result'], string> = { miss: 'miss', hit: 'hit', sunk: 'sunk!' };

/** Every shot of the game, newest first. */
interface MoveLogProps {
  game: GameView;
  /** Move shown by the replay, highlighted in the list. */
  currentSeq?: number | null;
}

export function MoveLog({ game, currentSeq = null }: MoveLogProps) {
  const enemy = opponentName(game);
  const moves = [...game.moves].reverse();
  return (
    <section className={styles.log} aria-label="Move log">
      <h2 className={styles.logTitle}>Moves</h2>
      {moves.length === 0 ? (
        <p className={styles.empty}>No shots yet.</p>
      ) : (
        <ol className={styles.list} reversed>
          {moves.map((move) => (
            <li
              key={move.seq}
              className={`${styles[move.result] ?? ''} ${move.seq === currentSeq ? styles.current : ''}`}
              aria-current={move.seq === currentSeq ? 'step' : undefined}
            >
              <span className={styles.who}>{move.by === 'you' ? 'You' : enemy}:</span> {move.coord}{' '}
              — {RESULT_TEXT[move.result]}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
