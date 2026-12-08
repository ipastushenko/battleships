import type { Request, RequestHandler, Response } from 'express';

import { AppError } from '../errors/app-error.js';
import { ErrorCode } from '../errors/error-codes.js';
import type { Player } from '../models/player.model.js';
import type { AuthService } from '../services/auth.service.js';

const BEARER_PREFIX = 'Bearer ';
/** Access tokens are JWTs; anything much longer is not ours. */
const MAX_TOKEN_LENGTH = 2048;

/** The raw `Authorization: Bearer …` token, if present. */
export function bearerToken(req: Request): string | undefined {
  const header = req.get('authorization');
  if (!header?.startsWith(BEARER_PREFIX)) return undefined;
  const token = header.slice(BEARER_PREFIX.length).trim();
  return token && token.length <= MAX_TOKEN_LENGTH ? token : undefined;
}

/** Requires a valid access token and stores the player in res.locals. */
export function requirePlayer(auth: AuthService): RequestHandler {
  return async (req, res, next) => {
    const token = bearerToken(req);
    if (!token) throw new AppError(ErrorCode.UNAUTHORIZED, 'Missing access token');
    res.locals.player = await auth.authenticate(token);
    next();
  };
}

/** Like requirePlayer, but anonymous requests pass (res.locals.player stays unset). */
export function optionalPlayer(auth: AuthService): RequestHandler {
  return async (req, res, next) => {
    const token = bearerToken(req);
    if (token) res.locals.player = await auth.authenticate(token);
    next();
  };
}

/** The authenticated player of this request (after requirePlayer). */
export function authenticatedPlayer(res: Response): Player {
  const { player } = res.locals;
  if (!player) throw new AppError(ErrorCode.UNAUTHORIZED, 'Not authenticated');
  return player;
}
