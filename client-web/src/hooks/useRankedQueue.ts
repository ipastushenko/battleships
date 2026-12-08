import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';

import type { RankedState } from '@/models/ranked.model';
import { onConnected } from '@/services/connection.service';
import { onRankedMatched, onRankedStatus, rankedService } from '@/services/ranked.service';
import { errorMessage } from '@/utils/error-messages';

/**
 * Searching for a ranked match. A match opens the new game. The search is restarted after
 * a reconnect (the server drops searches without a connection) and stopped on leaving.
 */
export function useRankedQueue() {
  const navigate = useNavigate();
  const [state, setState] = useState<RankedState>({ phase: 'idle' });
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const searching = useRef(false);

  const join = useCallback(async () => {
    const status = await rankedService.join();
    if (searching.current) setState({ phase: 'searching', status });
  }, []);

  const start = useCallback(async () => {
    setError(null);
    setPending(true);
    searching.current = true;
    try {
      await join();
    } catch (caught) {
      searching.current = false;
      setState({ phase: 'idle' });
      setError(errorMessage(caught));
    } finally {
      setPending(false);
    }
  }, [join]);

  const cancel = useCallback(async () => {
    searching.current = false;
    setState({ phase: 'idle' });
    await rankedService.leave().catch(() => undefined);
  }, []);

  useEffect(() => {
    const offStatus = onRankedStatus((status) => {
      if (searching.current) setState({ phase: 'searching', status });
    });
    const offMatched = onRankedMatched((gameUid) => {
      searching.current = false;
      void navigate(`/game/${gameUid}`);
    });
    const offConnected = onConnected(() => {
      if (searching.current) join().catch(() => undefined);
    });
    return () => {
      offStatus();
      offMatched();
      offConnected();
      if (searching.current) {
        searching.current = false;
        rankedService.leave().catch(() => undefined);
      }
    };
  }, [join, navigate]);

  return { state, error, pending, start, cancel };
}
