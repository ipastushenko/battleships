import type { Player } from '../models/player.model.js';
import type { PlayerRepository } from '../repositories/player.repository.js';
import type { RatingRepository } from '../repositories/rating.repository.js';

import type { ReadinessGuard } from './readiness.js';

export interface PlayerServiceDeps {
  players: PlayerRepository;
  ratings: RatingRepository;
  readiness: ReadinessGuard;
}

/** A player's own profile data. Sign-in lives in AuthService. */
export class PlayerService {
  constructor(private readonly deps: PlayerServiceDeps) {}

  async rename(player: Player, nickname: string): Promise<Player> {
    this.deps.readiness.assertReady();
    if (player.nickname === nickname) return player;
    return this.deps.players.updateNickname(player.uid, nickname);
  }

  /** Current Elo rating; null for guests. */
  async ratingOf(player: Player): Promise<number | null> {
    if (player.kind !== 'account') return null;
    return (await this.deps.ratings.find(player.uid))?.rating ?? null;
  }

  async touch(player: Player): Promise<void> {
    await this.deps.players.touchLastSeen(player.uid);
  }
}
