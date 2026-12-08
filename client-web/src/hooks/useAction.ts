import { useCallback, useState } from 'react';

import { errorMessage } from '@/utils/error-messages';

/**
 * Wraps an async action with pending and error state. `run` resolves to the result,
 * or to undefined when it failed (the error is then in `error`).
 */
export function useAction<A extends unknown[], R>(action: (...args: A) => Promise<R>) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(
    async (...args: A): Promise<R | undefined> => {
      setPending(true);
      setError(null);
      try {
        return await action(...args);
      } catch (caught) {
        setError(errorMessage(caught));
        return undefined;
      } finally {
        setPending(false);
      }
    },
    [action],
  );

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  return { run, pending, error, clearError };
}
