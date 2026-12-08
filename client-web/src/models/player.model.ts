export type PlayerKind = 'guest' | 'account';

/** The signed-in player, as the server describes them. */
export interface SessionPlayer {
  uid: string;
  nickname: string;
  /** guest: unrated games only; account: signed in with Google, can play ranked. */
  kind: PlayerKind;
  /** Elo rating of an account; null for guests. */
  rating: number | null;
}

/** Server answer to every sign-in or refresh. */
export interface SessionBody {
  accessToken: string;
  accessTokenExpiresInSec: number;
  player: SessionPlayer;
}

export type SessionState =
  | { status: 'loading' }
  | { status: 'unavailable' }
  | { status: 'signedOut' }
  | { status: 'signedIn'; player: SessionPlayer };
