import type { GameView } from '@/models/game.model';
import { opponentName } from '@/utils/labels';

import styles from './battle.module.css';

/** Whose turn it is, or why nobody can move right now. */
export function TurnBanner({ game }: { game: GameView }) {
  let text: string;
  let tone: 'you' | 'wait' | 'warn';
  if (!game.opponent.online && game.rated && game.turn === 'opponent') {
    text = `${opponentName(game)} is offline — they lose if their time runs out`;
    tone = 'warn';
  } else if (!game.opponent.online && !game.rated) {
    text = `${opponentName(game)} is offline — waiting for them to reconnect…`;
    tone = 'warn';
  } else if (game.turn === 'you') {
    text = 'Your turn — pick a cell on the enemy board';
    tone = 'you';
  } else {
    text = `${opponentName(game)}'s turn…`;
    tone = 'wait';
  }
  return (
    <p className={`${styles.banner} ${styles[tone]}`} role="status">
      {text}
    </p>
  );
}
