import type { Server } from 'socket.io';

import type { GameEvent } from '../../game/game-engine.js';
import { GameRepresenter } from '../../representers/game.representer.js';
import { ShotRepresenter } from '../../representers/shot.representer.js';
import type { GameNotifier, GameSnapshot } from '../../services/game-notifier.js';
import type { PresenceService } from '../../services/presence.service.js';

import { opponentOnline, playerRoom } from './game-viewer.js';

/**
 * Pushes game changes to every connection of each seated player, each with their own view:
 * `game:shot` per shot (for animation), then `game:state` with the full current state.
 */
export class SocketGameNotifier implements GameNotifier {
  constructor(
    private readonly io: Server,
    private readonly presence: PresenceService,
  ) {}

  gameChanged(snapshot: GameSnapshot, events: readonly GameEvent[]): void {
    for (const { seat, player } of snapshot.seats) {
      const room = this.io.to(playerRoom(player.uid));
      for (const event of events) {
        if (event.type === 'shot') {
          room.emit('game:shot', ShotRepresenter.event(snapshot.game.uid, event, seat));
        }
      }
      room.emit(
        'game:state',
        GameRepresenter.forViewer(snapshot, seat, opponentOnline(snapshot, seat, this.presence)),
      );
    }
  }
}
