import { MoveLog } from '@/components/battle/MoveLog';
import { TurnBanner } from '@/components/battle/TurnBanner';
import { Board } from '@/components/board/Board';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { lastShots, ownBoardCells, targetBoardCells } from '@/game/board-view';
import { coordKey } from '@/game/orientations';
import { useAction } from '@/hooks/useAction';
import type { Coord } from '@/models/coord.model';
import type { GameView } from '@/models/game.model';
import { gameService } from '@/services/game.service';
import { opponentName } from '@/utils/labels';

import styles from './game-page.module.css';
import { GameMenu } from './GameMenu';

/** The battle: shoot at the enemy board when it's your turn; both boards have coordinates. */
export function BattleScreen({
  game,
  onChange,
}: {
  game: GameView;
  onChange: (game: GameView) => void;
}) {
  const shoot = useAction(async (cell: Coord) => {
    onChange(await gameService.shoot(game.gameUid, cell));
  });
  const own = ownBoardCells(game);
  const target = targetBoardCells(game);
  const last = lastShots(game);
  // rated games run on the clock, so an offline opponent doesn't pause them
  const myTurn = game.turn === 'you' && (game.opponent.online || game.rated) && !shoot.pending;

  return (
    <>
      <TurnBanner game={game} />
      <div className={styles.boards}>
        <Board
          title={`Enemy waters — ${opponentName(game)}`}
          size={game.rules.boardSize}
          cells={target}
          highlight={last.target}
          onCellClick={(cell) => void shoot.run(cell)}
          canClick={(cell) => myTurn && !target.has(coordKey(cell))}
        />
        <Board title="Your fleet" size={game.rules.boardSize} cells={own} highlight={last.own} />
        <MoveLog game={game} />
      </div>
      <ErrorMessage message={shoot.error} />
      <GameMenu game={game} onChange={onChange} />
    </>
  );
}
