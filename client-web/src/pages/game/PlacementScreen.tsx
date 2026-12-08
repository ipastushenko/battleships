import { useEffect } from 'react';

import { Board } from '@/components/board/Board';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { PlacementControls } from '@/components/placement/PlacementControls';
import { ShapePicker } from '@/components/placement/ShapePicker';
import { SizePicker } from '@/components/placement/SizePicker';
import type { CellMap } from '@/game/board-view';
import { coordKey } from '@/game/orientations';
import { poseCells, toPlacements } from '@/game/placement';
import { useAction } from '@/hooks/useAction';
import { usePlacement } from '@/hooks/usePlacement';
import type { GameView } from '@/models/game.model';
import { clearDraft } from '@/services/draft-fleet.storage';
import { gameService } from '@/services/game.service';
import { opponentName } from '@/utils/labels';

import styles from './game-page.module.css';
import { GameMenu } from './GameMenu';

interface ScreenProps {
  game: GameView;
  onChange: (game: GameView) => void;
}

/** Both players place their fleets; then the battle starts. */
export function PlacementScreen({ game, onChange }: ScreenProps) {
  if (game.you.ready) return <WaitingForOpponent game={game} onChange={onChange} />;
  return <PlaceFleet game={game} onChange={onChange} />;
}

function PlaceFleet({ game, onChange }: ScreenProps) {
  const { rules } = game;
  const placement = usePlacement(rules, game.gameUid);
  const confirm = useAction(async () => {
    const next = await gameService.place(game.gameUid, toPlacements(rules, placement.ships));
    clearDraft(game.gameUid);
    onChange(next);
  });

  // keyboard shortcuts: R rotates, F flips
  const { rotate, flip } = placement;
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.target instanceof HTMLInputElement || event.ctrlKey || event.metaKey) return;
      const key = event.key.toLowerCase();
      if (key === 'r') rotate();
      if (key === 'f') flip();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [rotate, flip]);

  const cells: CellMap = new Map();
  for (const ship of placement.ships) {
    for (const cell of poseCells(rules, ship)) cells.set(coordKey(cell), 'ship');
  }
  const showShapes = placement.size !== null && placement.shapes.length > 1;

  return (
    <>
      <h1 className={styles.title}>Place your fleet</h1>
      <p className={styles.muted}>
        {game.opponent.ready
          ? `${opponentName(game)} is ready and waiting for you.`
          : `${opponentName(game)} is placing ships too.`}{' '}
        Ships may not touch, not even at the corners.
      </p>
      <div className={styles.boards}>
        <Board
          title="Your fleet"
          size={rules.boardSize}
          cells={cells}
          preview={placement.preview}
          selected={placement.selectedCells}
          onCellClick={placement.clickCell}
          onCellHover={placement.hoverCell}
        />
        <div className={styles.side}>
          <SizePicker
            rules={rules}
            remaining={placement.remaining}
            selectedSize={placement.size}
            onSelect={placement.selectSize}
          />
          {showShapes && (
            <ShapePicker
              rules={rules}
              shapes={placement.shapes}
              selectedShape={placement.shape}
              onSelect={placement.selectShape}
            />
          )}
          <p className={styles.muted}>
            {placement.selected
              ? 'Ship selected: rotate, flip or remove it, or click it again to deselect.'
              : placement.complete
                ? 'All ships placed. Press Ready when you are happy with them.'
                : 'Click the board to place the ship. Click a placed ship to change it.'}
          </p>
          <PlacementControls
            canRotate={placement.selected !== null || placement.shape !== null}
            canFlip={placement.canFlip}
            canRemove={placement.selected !== null}
            canClear={placement.ships.length > 0}
            canConfirm={placement.complete}
            pending={confirm.pending}
            onRotate={placement.rotate}
            onFlip={placement.flip}
            onRemove={placement.remove}
            onRandom={placement.random}
            onClear={placement.clear}
            onConfirm={() => void confirm.run()}
          />
          <ErrorMessage message={confirm.error} />
        </div>
      </div>
      <GameMenu game={game} onChange={onChange} />
    </>
  );
}

function WaitingForOpponent({ game, onChange }: ScreenProps) {
  const cells: CellMap = new Map();
  for (const ship of game.you.ships) {
    for (const cell of ship.cells) cells.set(coordKey(cell), 'ship');
  }
  return (
    <>
      <h1 className={styles.title}>Waiting for {opponentName(game)} to place ships…</h1>
      <Board title="Your fleet" size={game.rules.boardSize} cells={cells} />
      <GameMenu game={game} onChange={onChange} />
    </>
  );
}
