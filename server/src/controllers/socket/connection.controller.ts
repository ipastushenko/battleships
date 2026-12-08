import type { Server, Socket } from 'socket.io';

import type { Logger } from '../../logger.js';
import { socketPlayer } from '../../middlewares/socket-auth.middleware.js';
import type { Player } from '../../models/player.model.js';
import type { GameLobbyService } from '../../services/game-lobby.service.js';
import type { GamePlayService } from '../../services/game-play.service.js';
import type { PlayerService } from '../../services/player.service.js';
import type { PresenceService } from '../../services/presence.service.js';
import type { RankedMatchmakingService } from '../../services/ranked-matchmaking.service.js';

import { playerRoom } from './game-viewer.js';
import type { GameSocketController } from './game.controller.js';
import type { RankedSocketController } from './ranked.controller.js';

export interface ConnectionControllerDeps {
  lobby: GameLobbyService;
  play: GamePlayService;
  players: PlayerService;
  presence: PresenceService;
  games: GameSocketController;
  ranked: RankedSocketController;
  matchmaking: RankedMatchmakingService;
  logger: Logger;
}

/**
 * Connection lifecycle: joins the player's room, tracks presence and re-sends the state of
 * the player's active games, so a reconnect (network drop, reload, new tab) resumes play.
 */
export class ConnectionController {
  constructor(private readonly deps: ConnectionControllerDeps) {}

  register(io: Server): void {
    io.on('connection', (socket) => {
      this.onConnect(socket);
    });
  }

  private onConnect(socket: Socket): void {
    const { logger, presence } = this.deps;
    const player = socketPlayer(socket);
    logger.debug({ socketId: socket.id, playerUid: player.uid }, 'Socket connected');

    void socket.join(playerRoom(player.uid));
    presence.connected(player.uid);
    this.deps.games.register(socket);
    this.deps.ranked.register(socket);
    // always send current state: this socket may be a new tab of an already online player
    this.syncActiveGames(player, true);
    this.deps.players.touch(player).catch((error: unknown) => {
      logger.warn({ err: error }, 'Could not update last seen');
    });

    socket.on('disconnect', (reason) => {
      logger.debug({ socketId: socket.id, reason }, 'Socket disconnected');
      // the opponent needs to know only when the player's last connection closed
      if (presence.disconnected(player.uid)) {
        this.syncActiveGames(player, false);
        // nobody left to tell about a match: stop searching
        this.deps.matchmaking.leave(player.uid).catch((error: unknown) => {
          logger.warn({ err: error, playerUid: player.uid }, 'Could not leave the ranked queue');
        });
      }
    });
  }

  private syncActiveGames(player: Player, resumeComputer: boolean): void {
    this.deps.lobby
      .publishActiveGames(player)
      .then((snapshots) => {
        if (!resumeComputer) return;
        for (const { game } of snapshots) this.deps.play.resumeComputerTurn(game);
      })
      .catch((error: unknown) => {
        this.deps.logger.warn({ err: error, playerUid: player.uid }, 'Could not publish games');
      });
  }
}
