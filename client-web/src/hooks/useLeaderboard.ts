import { useCallback, useEffect, useState } from 'react';

import type { Leaderboard } from '@/models/leaderboard.model';
import { leaderboardService } from '@/services/leaderboard.service';
import { errorMessage } from '@/utils/error-messages';

type LeaderboardState =
  { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; board: Leaderboard };

/** Loads the leaderboard on mount; `reload` fetches it again. */
export function useLeaderboard() {
  const [state, setState] = useState<LeaderboardState>({ kind: 'loading' });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    leaderboardService
      .get()
      .then((board) => {
        if (active) setState({ kind: 'ready', board });
      })
      .catch((error: unknown) => {
        if (active) setState({ kind: 'error', message: errorMessage(error) });
      });
    return () => {
      active = false;
    };
  }, [version]);

  const reload = useCallback(() => {
    setState({ kind: 'loading' });
    setVersion((v) => v + 1);
  }, []);

  return { state, reload };
}
