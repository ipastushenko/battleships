import { useEffect, useState } from 'react';

import type { GameView, OpenResult } from '@/models/game.model';
import { isConnected, onConnected } from '@/services/connection.service';
import { gameService, onGameState } from '@/services/game.service';
import { saveSeatToken } from '@/services/seat-token.storage';
import { errorMessage } from '@/utils/error-messages';

export type GameScreenState =
  | { kind: 'loading' }
  | { kind: 'joinable'; preview: Extract<OpenResult, { kind: 'joinable' }>['preview'] }
  | { kind: 'full' }
  | { kind: 'seated'; game: GameView }
  | { kind: 'error'; message: string };

/**
 * Follows one game: asks the server what this player may see (on every reconnect, so reloads
 * and network drops land on the right screen) and applies the states the server pushes.
 */
export function useGame(gameUid: string, playerUid: string | null, seatToken: string | null) {
  const [state, setState] = useState<GameScreenState>({ kind: 'loading' });

  useEffect(() => {
    if (!playerUid) return;
    let active = true;

    const load = (): void => {
      gameService
        .open(gameUid, seatToken ?? undefined)
        .then((result) => {
          if (!active) return;
          if (result.kind === 'seated') {
            if (seatToken) saveSeatToken(gameUid, seatToken);
            setState({ kind: 'seated', game: result.game });
          } else if (result.kind === 'joinable') {
            setState({ kind: 'joinable', preview: result.preview });
          } else {
            setState({ kind: 'full' });
          }
        })
        .catch((error: unknown) => {
          if (active) setState({ kind: 'error', message: errorMessage(error) });
        });
    };

    const stopState = onGameState((game) => {
      if (game.gameUid === gameUid) setState({ kind: 'seated', game });
    });
    const stopConnected = onConnected(load);
    if (isConnected()) load();
    return () => {
      active = false;
      stopState();
      stopConnected();
    };
  }, [gameUid, playerUid, seatToken]);

  /** Applies a state returned by an action (pushes may arrive a moment later). */
  const apply = (game: GameView | undefined): void => {
    if (game?.gameUid === gameUid) setState({ kind: 'seated', game });
  };

  return { state, apply };
}
