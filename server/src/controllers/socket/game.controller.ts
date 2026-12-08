import type { Socket } from 'socket.io';

import type { Logger } from '../../logger.js';
import { socketClientIp } from '../../middlewares/client-ip.js';
import { socketPlayer } from '../../middlewares/socket-auth.middleware.js';
import type { Player } from '../../models/player.model.js';
import {
  GameRepresenter,
  type GameBody,
  type SeatedGameBody,
} from '../../representers/game.representer.js';
import type { GameLobbyService, SeatedGame } from '../../services/game-lobby.service.js';
import type { GameSnapshot } from '../../services/game-notifier.js';
import type { GamePlayService } from '../../services/game-play.service.js';
import { seatOf } from '../../services/game-store.js';
import type { PresenceService } from '../../services/presence.service.js';
import {
  createGameSchema,
  gameRefSchema,
  joinGameSchema,
  openGameSchema,
  placeFleetSchema,
  shootSchema,
} from '../../validators/game.validators.js';
import { validate } from '../../validators/validate.js';

import { opponentOnline } from './game-viewer.js';
import { onRequest } from './socket-handler.js';

export interface GameSocketControllerDeps {
  lobby: GameLobbyService;
  play: GamePlayService;
  presence: PresenceService;
  logger: Logger;
  trustProxy: boolean;
}

/** `game:*` requests. Validates input, calls services, answers with representations. */
export class GameSocketController {
  constructor(private readonly deps: GameSocketControllerDeps) {}

  register(socket: Socket): void {
    const { lobby, play, logger } = this.deps;
    const player = socketPlayer(socket);
    const ip = socketClientIp(socket, this.deps.trustProxy);
    const on = (event: string, handler: Parameters<typeof onRequest>[3]): void => {
      onRequest(socket, logger, event, handler);
    };

    on('game:create', async (payload) => {
      const input = validate(createGameSchema, payload);
      return this.seated(await lobby.create(player, ip, input));
    });
    on('game:join', async (payload) =>
      this.seated(await lobby.join(player, validate(joinGameSchema, payload))),
    );
    on('game:quickMatch', async () => this.seated(await lobby.quickMatch(player, ip)));
    on('game:open', async (payload) => {
      const { gameUid, seatToken } = validate(openGameSchema, payload);
      const result = await lobby.open(player, gameUid, seatToken);
      if (result.kind === 'seated') {
        const { snapshot, seat } = result;
        return GameRepresenter.seatedOpen(
          snapshot,
          seat,
          opponentOnline(snapshot, seat, this.deps.presence),
        );
      }
      return result.kind === 'joinable'
        ? GameRepresenter.joinable(result.snapshot)
        : GameRepresenter.full();
    });
    on('game:cancel', async (payload) => {
      const { gameUid } = validate(gameRefSchema, payload);
      return this.view(player, await lobby.cancel(player, gameUid));
    });
    on('game:place', async (payload) => {
      const { gameUid, ships } = validate(placeFleetSchema, payload);
      return this.view(player, await play.placeFleet(player, gameUid, ships));
    });
    on('game:shoot', async (payload) => {
      const { gameUid, x, y } = validate(shootSchema, payload);
      return this.view(player, await play.shoot(player, gameUid, { x, y }));
    });
    on('game:resign', async (payload) => {
      const { gameUid } = validate(gameRefSchema, payload);
      return this.view(player, await play.resign(player, gameUid));
    });
    on('game:active', async () => {
      const snapshots = await lobby.activeGames(player);
      return GameRepresenter.list(
        snapshots.flatMap((snapshot) => {
          const seat = seatOf(snapshot.seats, player);
          if (!seat) return [];
          return [
            {
              source: snapshot,
              viewer: seat,
              opponentOnline: opponentOnline(snapshot, seat, this.deps.presence),
            },
          ];
        }),
      );
    });
  }

  private seated({ snapshot, seat, seatToken }: SeatedGame): SeatedGameBody {
    return GameRepresenter.seated(
      snapshot,
      seat,
      opponentOnline(snapshot, seat, this.deps.presence),
      seatToken,
    );
  }

  /** The acting player always holds a seat here: services reject everyone else. */
  private view(player: Player, snapshot: GameSnapshot): GameBody {
    const seat = seatOf(snapshot.seats, player) ?? 1;
    return GameRepresenter.forViewer(
      snapshot,
      seat,
      opponentOnline(snapshot, seat, this.deps.presence),
    );
  }
}
