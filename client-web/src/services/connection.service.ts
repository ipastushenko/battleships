import { connectSocket, socket } from '@/api/socket-client';
import type { ConnectionState } from '@/models/connection.model';

import { getSession, refreshSession, signOutLocally, subscribeSession } from './auth.service';

/** Retry delay after the server refused the handshake for a temporary reason. */
const HANDSHAKE_RETRY_MS = 2_000;

/**
 * Keeps the socket connected while signed in and reports changes. Socket.IO reconnects by
 * itself after network drops; refused handshakes are handled here: an expired access token
 * is refreshed, an unknown player is signed out, anything else is retried.
 */
export function watchConnection(onChange: (state: ConnectionState) => void): () => void {
  let retryTimer: ReturnType<typeof setTimeout> | undefined;

  const retrySoon = (): void => {
    clearTimeout(retryTimer);
    retryTimer = setTimeout(connectSocket, HANDSHAKE_RETRY_MS);
  };
  const onConnect = (): void => {
    onChange('connected');
  };
  const onDisconnect = (): void => {
    onChange('disconnected');
  };
  const onConnectError = (error: Error): void => {
    onChange('disconnected');
    if (error.message === 'TOKEN_EXPIRED') {
      void refreshSession().then((token) => {
        if (token) connectSocket();
      });
    } else if (error.message === 'UNAUTHORIZED' || error.message === 'SESSION_EXPIRED') {
      signOutLocally();
    } else if (!socket.active) {
      // a server-side refusal (e.g. still starting) is not retried automatically
      retrySoon();
    }
  };
  const followSession = (): void => {
    if (getSession().status === 'signedIn') connectSocket();
  };

  socket.on('connect', onConnect);
  socket.on('disconnect', onDisconnect);
  socket.on('connect_error', onConnectError);
  const unsubscribe = subscribeSession(followSession);
  onChange(socket.connected ? 'connected' : 'connecting');
  followSession();

  return () => {
    clearTimeout(retryTimer);
    unsubscribe();
    socket.off('connect', onConnect);
    socket.off('disconnect', onDisconnect);
    socket.off('connect_error', onConnectError);
  };
}

/** Calls `listener` on every successful (re)connect. */
export function onConnected(listener: () => void): () => void {
  socket.on('connect', listener);
  return () => {
    socket.off('connect', listener);
  };
}

export function isConnected(): boolean {
  return socket.connected;
}
