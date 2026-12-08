import { ClientEvent, ServerEvent } from '@/api/events';
import { socket, socketRequest } from '@/api/socket-client';
import type { Coord } from '@/models/coord.model';
import type {
  CreateGameOptions,
  GameView,
  OpenResult,
  SeatedGame,
  ShotEvent,
} from '@/models/game.model';

import { saveSeatToken } from './seat-token.storage';

interface GameBody {
  game: GameView;
}

async function seated(request: Promise<SeatedGame>): Promise<GameView> {
  const { game, seatToken } = await request;
  saveSeatToken(game.gameUid, seatToken);
  return game;
}

/** Game requests over the socket. The server validates everything; these just send intent. */
export const gameService = {
  create(options: CreateGameOptions): Promise<GameView> {
    return seated(socketRequest<SeatedGame>(ClientEvent.create, options));
  },

  join(ref: { gameUid: string } | { code: string }): Promise<GameView> {
    return seated(socketRequest<SeatedGame>(ClientEvent.join, ref));
  },

  quickMatch(): Promise<GameView> {
    return seated(socketRequest<SeatedGame>(ClientEvent.quickMatch));
  },

  open(gameUid: string, seatToken?: string): Promise<OpenResult> {
    return socketRequest<OpenResult>(
      ClientEvent.open,
      seatToken ? { gameUid, seatToken } : { gameUid },
    );
  },

  async cancel(gameUid: string): Promise<GameView> {
    return (await socketRequest<GameBody>(ClientEvent.cancel, { gameUid })).game;
  },

  async place(gameUid: string, ships: { shape: string; cells: Coord[] }[]): Promise<GameView> {
    return (await socketRequest<GameBody>(ClientEvent.place, { gameUid, ships })).game;
  },

  async shoot(gameUid: string, cell: Coord): Promise<GameView> {
    return (await socketRequest<GameBody>(ClientEvent.shoot, { gameUid, ...cell })).game;
  },

  async resign(gameUid: string): Promise<GameView> {
    return (await socketRequest<GameBody>(ClientEvent.resign, { gameUid })).game;
  },

  async active(): Promise<GameView[]> {
    return (await socketRequest<{ games: GameView[] }>(ClientEvent.active)).games;
  },
};

/** Game states pushed by the server (any of the player's games). */
export function onGameState(listener: (game: GameView) => void): () => void {
  const handler = (body: GameBody): void => {
    listener(body.game);
  };
  socket.on(ServerEvent.state, handler);
  return () => {
    socket.off(ServerEvent.state, handler);
  };
}

/** Individual shots as they happen (for highlighting the latest move). */
export function onShot(listener: (shot: ShotEvent) => void): () => void {
  socket.on(ServerEvent.shot, listener);
  return () => {
    socket.off(ServerEvent.shot, listener);
  };
}
