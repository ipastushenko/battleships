import type { GameEvent } from '../game/game-engine.js';
import type { Ruleset } from '../game/rules/index.js';
import type { Game } from '../models/game.model.js';
import type { GameRatings } from '../models/rating.model.js';
import type { SeatPlayer } from '../repositories/game-player.repository.js';

/** Everything needed to show a game to its players. */
export interface GameSnapshot {
  game: Game;
  ruleset: Ruleset;
  /** Room code while the game is active, otherwise null. */
  code: string | null;
  /** Human seats (the computer has no seat row). */
  seats: SeatPlayer[];
  /** Both seats' ratings in a rated game, otherwise null. */
  ratings: GameRatings | null;
  /** Time left on a rated game's clock when this snapshot was taken. */
  clock: { msLeft: number } | null;
}

/**
 * Pushes game changes to connected players. Implemented by the socket layer,
 * so services never depend on the transport.
 */
export interface GameNotifier {
  gameChanged: (snapshot: GameSnapshot, events: readonly GameEvent[]) => void;
}
