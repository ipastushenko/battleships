import type { Socket } from 'socket.io';

import { AppError } from '../errors/app-error.js';
import { ErrorCode } from '../errors/error-codes.js';
import type { Player } from '../models/player.model.js';
import { representError, type ErrorBody } from '../representers/error.representer.js';
import type { AuthService } from '../services/auth.service.js';

type SocketMiddleware = (socket: Socket, next: (error?: Error) => void) => void;

const MAX_TOKEN_LENGTH = 2048;

/** Error passed to the client's `connect_error`: message = code, data = public error body. */
class SocketAuthError extends Error {
  constructor(readonly data: ErrorBody) {
    super(data.code);
  }
}

function authError(error: unknown): SocketAuthError {
  return new SocketAuthError(representError(error).body);
}

const players = new WeakMap<Socket, Player>();

/**
 * Requires `auth: { token: <access token> }` in the handshake. An expired token fails with
 * TOKEN_EXPIRED, so the client refreshes it and connects again.
 */
export function socketAuth(auth: AuthService): SocketMiddleware {
  return (socket, next) => {
    const handshake: unknown = socket.handshake.auth;
    const raw =
      typeof handshake === 'object' && handshake !== null && 'token' in handshake
        ? handshake.token
        : null;
    if (typeof raw !== 'string' || raw === '' || raw.length > MAX_TOKEN_LENGTH) {
      next(authError(new AppError(ErrorCode.UNAUTHORIZED, 'Missing access token')));
      return;
    }
    auth
      .authenticate(raw)
      .then((player) => {
        players.set(socket, player);
        next();
      })
      .catch((error: unknown) => {
        next(authError(error));
      });
  };
}

/** The authenticated player of a socket (after socketAuth). */
export function socketPlayer(socket: Socket): Player {
  const player = players.get(socket);
  if (!player) throw new AppError(ErrorCode.UNAUTHORIZED, 'Not authenticated');
  return player;
}
