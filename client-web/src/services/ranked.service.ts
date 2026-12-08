import { ClientEvent, ServerEvent } from '@/api/events';
import { socket, socketRequest } from '@/api/socket-client';
import type { RankedStatus } from '@/models/ranked.model';

/** The ranked queue over the socket. */
export const rankedService = {
  join(): Promise<RankedStatus> {
    return socketRequest<RankedStatus>(ClientEvent.rankedJoin);
  },

  async leave(): Promise<void> {
    await socketRequest<{ left: boolean }>(ClientEvent.rankedLeave);
  },
};

export function onRankedStatus(listener: (status: RankedStatus) => void): () => void {
  socket.on(ServerEvent.rankedStatus, listener);
  return () => {
    socket.off(ServerEvent.rankedStatus, listener);
  };
}

export function onRankedMatched(listener: (gameUid: string) => void): () => void {
  const handler = (body: { gameUid: string }): void => {
    listener(body.gameUid);
  };
  socket.on(ServerEvent.rankedMatched, handler);
  return () => {
    socket.off(ServerEvent.rankedMatched, handler);
  };
}
