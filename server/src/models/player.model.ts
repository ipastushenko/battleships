/** guest: plays unrated games only; account: signed in (Google), can play ranked. */
export type PlayerKind = 'guest' | 'account';

/** A player identity. Guests and accounts both get JWT sessions. */
export interface Player {
  uid: string;
  nickname: string;
  kind: PlayerKind;
}
