import type { Server, Socket } from 'socket.io';

import type { Logger } from '../../logger.js';
import { socketPlayer } from '../../middlewares/socket-auth.middleware.js';
import { RankedRepresenter } from '../../representers/ranked.representer.js';
import type {
  QueueStatus,
  RankedMatchmakingService,
  RankedNotifier,
} from '../../services/ranked-matchmaking.service.js';
import { emptyPayloadSchema } from '../../validators/ranked.validators.js';
import { validate } from '../../validators/validate.js';

import { playerRoom } from './game-viewer.js';
import { onRequest } from './socket-handler.js';

/** `ranked:join` / `ranked:leave`. */
export class RankedSocketController {
  constructor(
    private readonly ranked: RankedMatchmakingService,
    private readonly logger: Logger,
  ) {}

  register(socket: Socket): void {
    const player = socketPlayer(socket);
    onRequest(socket, this.logger, 'ranked:join', async (payload) => {
      validate(emptyPayloadSchema, payload);
      return RankedRepresenter.status(await this.ranked.join(player));
    });
    onRequest(socket, this.logger, 'ranked:leave', async (payload) => {
      validate(emptyPayloadSchema, payload);
      return RankedRepresenter.left(await this.ranked.leave(player.uid));
    });
  }
}

/** Sends `ranked:matched` / `ranked:status` to all of a player's connections. */
export class SocketRankedNotifier implements RankedNotifier {
  constructor(private readonly io: Server) {}

  matched(playerUid: string, gameUid: string): void {
    this.io.to(playerRoom(playerUid)).emit('ranked:matched', RankedRepresenter.matched(gameUid));
  }

  status(playerUid: string, status: QueueStatus): void {
    this.io.to(playerRoom(playerUid)).emit('ranked:status', RankedRepresenter.status(status));
  }
}
