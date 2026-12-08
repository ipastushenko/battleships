import { useEffect, useState } from 'react';

import type { GameView } from '@/models/game.model';
import { isConnected, onConnected } from '@/services/connection.service';
import { gameService, onGameState } from '@/services/game.service';

const ACTIVE: ReadonlySet<GameView['status']> = new Set(['waiting', 'placement', 'playing']);

/** The player's unfinished games, kept fresh by server pushes. */
export function useActiveGames(playerUid: string | null): GameView[] {
  const [games, setGames] = useState<GameView[]>([]);

  useEffect(() => {
    if (!playerUid) return;
    let active = true;
    const load = (): void => {
      gameService
        .active()
        .then((list) => {
          if (active) setGames(list);
        })
        .catch(() => {
          // the list is a convenience; the home page works without it
        });
    };
    const stopState = onGameState((game) => {
      setGames((current) => {
        const others = current.filter((g) => g.gameUid !== game.gameUid);
        return ACTIVE.has(game.status) ? [game, ...others] : others;
      });
    });
    const stopConnected = onConnected(load);
    if (isConnected()) load();
    return () => {
      active = false;
      stopState();
      stopConnected();
    };
  }, [playerUid]);

  return games;
}
