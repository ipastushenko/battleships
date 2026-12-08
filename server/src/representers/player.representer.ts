import type { Player, PlayerKind } from '../models/player.model.js';

import { represent, type Representation } from './representation.js';

export interface PlayerSelfData {
  uid: string;
  nickname: string;
  kind: PlayerKind;
  /** Elo rating of an account; null for guests. */
  rating: number | null;
}

export type PlayerSelfBody = Representation<PlayerSelfData>;
export type PlayerPublicBody = Representation<{ nickname: string }>;

/** Whitelisted player output. Google ids, sessions and timestamps never leave the server. */
export const PlayerRepresenter = {
  selfData(player: Player, rating: number | null): PlayerSelfData {
    return { uid: player.uid, nickname: player.nickname, kind: player.kind, rating };
  },

  /** The player looking at their own identity. */
  self(player: Player, rating: number | null): PlayerSelfBody {
    return represent(PlayerRepresenter.selfData(player, rating));
  },

  /** What an opponent may see. */
  public(player: Player): PlayerPublicBody {
    return represent({ nickname: player.nickname });
  },
};
