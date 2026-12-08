import { io, type Socket } from 'socket.io-client';

import { env } from '@/config/env';
import { ApiError } from '@/errors/api-error';
import type { ApiErrorBody } from '@/models/error.model';

import type { ClientEvent } from './events';

const REQUEST_TIMEOUT_MS = 10_000;

let tokenProvider: () => Promise<string | null> = () => Promise.resolve(null);

/** The single socket connection of the app. The handshake carries a fresh access token. */
export const socket: Socket = io(env.serverUrl, {
  autoConnect: false,
  auth: (send) => {
    void tokenProvider().then((token) => {
      send({ token });
    });
  },
});

/** Where the socket gets a valid access token at every (re)connect. */
export function setSocketTokenProvider(provider: () => Promise<string | null>): void {
  tokenProvider = provider;
}

export function connectSocket(): void {
  if (!socket.connected) socket.connect();
}

/** Drops the connection and connects again (e.g. with a new token). */
export function reconnectSocket(): void {
  socket.disconnect();
  socket.connect();
}

type Ack<T> = { ok: true; data: T } | { ok: false; error: ApiErrorBody };

/** Request/response over the socket. Throws ApiError with the server's code on failure. */
export async function socketRequest<T>(event: ClientEvent, payload?: unknown): Promise<T> {
  if (!socket.connected) {
    throw new ApiError({ code: 'NETWORK', message: 'Not connected to the server' });
  }
  let ack: Ack<T>;
  try {
    const timed = socket.timeout(REQUEST_TIMEOUT_MS);
    ack = (
      payload === undefined
        ? await timed.emitWithAck(event)
        : await timed.emitWithAck(event, payload)
    ) as Ack<T>;
  } catch {
    throw new ApiError({ code: 'NETWORK', message: 'The server did not answer in time' });
  }
  if (!ack.ok) throw new ApiError(ack.error);
  return ack.data;
}
