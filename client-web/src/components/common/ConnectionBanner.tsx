import type { ConnectionState } from '@/models/connection.model';

import styles from './connection-banner.module.css';

const TEXT: Record<ConnectionState, string> = {
  connecting: 'Connecting to server…',
  connected: 'Connected to server',
  disconnected: 'Reconnecting…',
};

export function ConnectionBanner({ state }: { state: ConnectionState }) {
  return (
    <p className={state === 'connected' ? styles.ok : styles.warn} role="status">
      {TEXT[state]}
    </p>
  );
}
