import { Link } from 'react-router';

import { MoveLog } from '@/components/battle/MoveLog';
import { Board } from '@/components/board/Board';
import { RatingChange } from '@/components/rating/RatingChange';
import { ReplayControls } from '@/components/replay/ReplayControls';
import { lastShots, ownBoardCells, targetBoardCells } from '@/game/board-view';
import { replayView } from '@/game/replay';
import { useReplay } from '@/hooks/useReplay';
import type { GameView } from '@/models/game.model';
import { finishReasonText, opponentName } from '@/utils/labels';

import styles from './game-page.module.css';

function headline(game: GameView): string {
  if (game.status === 'cancelled') return 'The game was cancelled';
  if (game.winner === 'you') return 'Victory! 🎉';
  if (game.winner === 'opponent') return `${opponentName(game)} won`;
  return 'The game ended without a winner';
}

/**
 * A finished game, also when reopened later by its link: the result, both fleets uncovered
 * and a shot-by-shot replay. This is the game's history (there is no separate list of games).
 */
export function ResultScreen({ game }: { game: GameView }) {
  const shots = game.moves.filter((m) => m.by === 'you').length;
  return (
    <>
      <h1 className={styles.title}>{headline(game)}</h1>
      <p className={styles.muted}>
        {game.rated && <span className={styles.badge}>Ranked</span>}{' '}
        <span className={styles.badge}>Rules v{game.rules.version}</span>
        {game.status === 'finished' && (
          <>
            {' '}
            {finishReasonText(game.finishReason)} · {shots} shots by you · {game.moveCount} in total
          </>
        )}
      </p>
      {game.ratingChange && (
        <p className={styles.ratings}>
          <RatingChange label="You" {...game.ratingChange.you} />
          <RatingChange label={opponentName(game)} {...game.ratingChange.opponent} />
        </p>
      )}
      {game.status === 'finished' && <Replay game={game} />}
      <div className={styles.menu}>
        <Link to="/">Play again</Link>
      </div>
    </>
  );
}

function Replay({ game }: { game: GameView }) {
  const replay = useReplay(game.moves.length);
  const view = replayView(game, replay.step);
  const last = lastShots(view);
  return (
    <>
      <ReplayControls
        step={replay.step}
        total={replay.total}
        playing={replay.playing}
        onFirst={replay.first}
        onBack={replay.back}
        onForward={replay.forward}
        onLast={replay.last}
        onTogglePlay={replay.togglePlay}
      />
      <div className={styles.boards}>
        <Board
          title={`${opponentName(game)}'s fleet`}
          size={game.rules.boardSize}
          cells={targetBoardCells(view)}
          highlight={last.target}
        />
        <Board
          title="Your fleet"
          size={game.rules.boardSize}
          cells={ownBoardCells(view)}
          highlight={last.own}
        />
        <MoveLog game={game} currentSeq={view.moves.at(-1)?.seq ?? null} />
      </div>
    </>
  );
}
