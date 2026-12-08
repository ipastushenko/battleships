import { z } from 'zod';

import { setHttpAuth, httpRequest } from '@/api/http-client';
import { reconnectSocket, setSocketTokenProvider, socket } from '@/api/socket-client';
import { isApiError } from '@/errors/api-error';
import type { SessionBody, SessionPlayer, SessionState } from '@/models/player.model';

import { readStored, writeStored } from './storage';

/** Refresh a little before the access token expires, so requests never race its expiry. */
const EXPIRY_MARGIN_MS = 30_000;
/** Storage key of the old anonymous identity (before accounts); removed on start. */
const LEGACY_IDENTITY_KEY = 'battleship.identity.v1';
/**
 * "This browser has a session cookie" (no secret: the cookie itself is httpOnly). Lets a
 * first visit skip the refresh request that would only answer 401.
 */
const SESSION_HINT_KEY = 'battleship.session.v1';

function setSessionHint(present: boolean): void {
  writeStored(SESSION_HINT_KEY, present ? true : null);
}

let state: SessionState = { status: 'loading' };
let accessToken: string | null = null;
let accessTokenExpiresAt = 0;
let refreshing: Promise<string | null> | null = null;
const listeners = new Set<() => void>();

function setState(next: SessionState): void {
  state = next;
  for (const listener of listeners) listener();
}

/** For useSyncExternalStore. */
export function getSession(): SessionState {
  return state;
}

export function subscribeSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function applySession(body: SessionBody): SessionPlayer {
  accessToken = body.accessToken;
  accessTokenExpiresAt = Date.now() + body.accessTokenExpiresInSec * 1000;
  setSessionHint(true);
  setState({ status: 'signedIn', player: body.player });
  return body.player;
}

/** Forgets the session in this tab (the server already ended it or refused it). */
export function signOutLocally(): void {
  accessToken = null;
  accessTokenExpiresAt = 0;
  setSessionHint(false);
  socket.disconnect();
  setState({ status: 'signedOut' });
}

/**
 * Gets a new access token with the refresh cookie. One request at a time: parallel callers
 * share it. Returns null when there is no valid session any more.
 */
export function refreshSession(): Promise<string | null> {
  refreshing ??= httpRequest<SessionBody>('/auth/refresh', { method: 'POST', authenticated: false })
    .then((body) => {
      applySession(body);
      return body.accessToken;
    })
    .catch((error: unknown) => {
      if (isApiError(error) && error.code === 'NETWORK') {
        // the server is unreachable: keep a known session, otherwise we can't tell yet
        if (state.status === 'loading') setState({ status: 'unavailable' });
      } else {
        signOutLocally();
      }
      return null;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

/** A valid access token (refreshed when about to expire), or null when signed out. */
export async function getAccessToken(): Promise<string | null> {
  if (!accessToken) return null;
  if (Date.now() > accessTokenExpiresAt - EXPIRY_MARGIN_MS) return refreshSession();
  return accessToken;
}

setHttpAuth({ getAccessToken, refreshAccessToken: refreshSession });
setSocketTokenProvider(getAccessToken);

/** Restores the session from the refresh cookie on page load. */
export async function bootstrapSession(): Promise<void> {
  try {
    localStorage.removeItem(LEGACY_IDENTITY_KEY);
  } catch {
    // storage disabled: nothing to clean up
  }
  if (readStored(SESSION_HINT_KEY, z.literal(true)) === null) {
    setState({ status: 'signedOut' });
    return;
  }
  setState({ status: 'loading' });
  await refreshSession();
  if (state.status === 'loading') setState({ status: 'signedOut' });
}

async function signIn(
  path: string,
  body: unknown,
  withCurrentToken: boolean,
): Promise<SessionPlayer> {
  // a guest presents their token, so the server can upgrade them instead of creating a new player
  const token = withCurrentToken ? await getAccessToken() : null;
  const session = await httpRequest<SessionBody>(path, { method: 'POST', body, token });
  const player = applySession(session);
  reconnectSocket(); // the socket remembers who connected: reconnect as the new identity
  return player;
}

export function continueAsGuest(nickname: string): Promise<SessionPlayer> {
  return signIn('/auth/guest', { nickname }, false);
}

/** Google sign-in with the ID token from Google's button. A guest becomes that account. */
export function signInWithGoogle(credential: string): Promise<SessionPlayer> {
  return signIn('/auth/google', { credential }, true);
}

/** Local testing only (server must allow it). */
export function devSignIn(nickname: string): Promise<SessionPlayer> {
  return signIn('/auth/dev', { nickname }, true);
}

export async function signOut(): Promise<void> {
  try {
    await httpRequest<undefined>('/auth/logout', { method: 'POST', authenticated: false });
  } finally {
    signOutLocally();
  }
}

export async function rename(nickname: string): Promise<SessionPlayer> {
  const player = await httpRequest<SessionPlayer>('/players/me', {
    method: 'PUT',
    body: { nickname },
  });
  setState({ status: 'signedIn', player });
  return player;
}

/** Reloads the player's data (e.g. the rating after a ranked game). */
export async function reloadPlayer(): Promise<void> {
  const player = await httpRequest<SessionPlayer>('/players/me');
  if (state.status === 'signedIn') setState({ status: 'signedIn', player });
}
