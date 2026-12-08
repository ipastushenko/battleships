import type { Seat } from '../../models/game.model.js';
import type { GameSnapshot } from '../../services/game-notifier.js';
import type { PresenceService } from '../../services/presence.service.js';

/** Whether the human in the other seat has an open connection. */
export function opponentOnline(
  snapshot: GameSnapshot,
  viewer: Seat,
  presence: PresenceService,
): boolean {
  const opponent = snapshot.seats.find((s) => s.seat !== viewer);
  return opponent ? presence.isOnline(opponent.player.uid) : false;
}

/** Socket.IO room with all connections of one player. */
export function playerRoom(playerUid: string): string {
  return `player:${playerUid}`;
}
