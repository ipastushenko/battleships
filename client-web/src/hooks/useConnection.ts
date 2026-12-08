import { createContext, useContext, useEffect, useState } from 'react';

import type { ConnectionState } from '@/models/connection.model';
import { watchConnection } from '@/services/connection.service';

export const ConnectionContext = createContext<ConnectionState>('connecting');

/** Keeps the socket connected; use once, at the app root. */
export function useConnectionWatcher(): ConnectionState {
  const [state, setState] = useState<ConnectionState>('connecting');
  useEffect(() => watchConnection(setState), []);
  return state;
}

/** Current connection state anywhere below the root. */
export function useConnection(): ConnectionState {
  return useContext(ConnectionContext);
}
