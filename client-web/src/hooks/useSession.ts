import { useEffect, useSyncExternalStore } from 'react';

import type { GameView } from '@/models/game.model';
import type { SessionPlayer, SessionState } from '@/models/player.model';
import {
  continueAsGuest,
  devSignIn,
  getSession,
  reloadPlayer,
  rename,
  signInWithGoogle,
  signOut,
  subscribeSession,
} from '@/services/auth.service';

import { useAction } from './useAction';

/** The current sign-in state (loading / signed out / signed in with a player). */
export function useSession(): SessionState {
  return useSyncExternalStore(subscribeSession, getSession);
}

/** The signed-in player. Only for screens that App renders after sign-in. */
export function useSessionPlayer(): SessionPlayer {
  const session = useSession();
  if (session.status !== 'signedIn') throw new Error('useSessionPlayer used while signed out');
  return session.player;
}

/** Sign-in/out actions, each with its own pending and error state. */
export function useGuestSignIn() {
  return useAction(continueAsGuest);
}

export function useGoogleSignIn() {
  return useAction(signInWithGoogle);
}

export function useDevSignIn() {
  return useAction(devSignIn);
}

export function useRename() {
  return useAction(rename);
}

export function useSignOut() {
  return useAction(signOut);
}

/** Reloads the player's own rating once a rated game they play has been decided. */
export function useRatingSync(game: GameView | null): void {
  const decidedRatedGame = game?.ratingChange ? game.gameUid : null;
  useEffect(() => {
    if (decidedRatedGame) reloadPlayer().catch(() => undefined);
  }, [decidedRatedGame]);
}
