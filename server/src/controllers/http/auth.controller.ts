import type { Request, RequestHandler, Response } from 'express';

import { AppError } from '../../errors/app-error.js';
import { ErrorCode } from '../../errors/error-codes.js';
import {
  clearRefreshCookie,
  isNativeClient,
  readRefreshToken,
  setRefreshCookie,
} from '../../middlewares/auth-cookie.js';
import { bearerToken } from '../../middlewares/http-auth.middleware.js';
import { AuthRepresenter } from '../../representers/auth.representer.js';
import type { AuthService, IssuedSession } from '../../services/auth.service.js';
import type { PlayerService } from '../../services/player.service.js';
import {
  devSignInSchema,
  googleSignInSchema,
  guestSignInSchema,
} from '../../validators/auth.validators.js';
import { validate } from '../../validators/validate.js';

export interface AuthControllerDeps {
  auth: AuthService;
  players: PlayerService;
  cookieSecure: boolean;
  /** Closes the player's open sockets (after sign-out). */
  disconnectPlayer: (playerUid: string) => void;
}

/** /api/auth/* — sign-in, token refresh and sign-out. */
export class AuthController {
  constructor(private readonly deps: AuthControllerDeps) {}

  /** POST /api/auth/guest */
  readonly guest: RequestHandler = async (req, res) => {
    const { nickname } = validate(guestSignInSchema, req.body);
    await this.respond(req, res, await this.deps.auth.guest(nickname, req.ip ?? 'unknown'), 201);
  };

  /** POST /api/auth/google — a guest's access token (optional) upgrades that guest. */
  readonly google: RequestHandler = async (req, res) => {
    const { credential } = validate(googleSignInSchema, req.body);
    await this.respond(req, res, await this.deps.auth.google(credential, bearerToken(req)));
  };

  /** POST /api/auth/dev — local testing only (FEATURE_DISABLED unless enabled). */
  readonly dev: RequestHandler = async (req, res) => {
    const { nickname } = validate(devSignInSchema, req.body);
    const issued = await this.deps.auth.dev(nickname, req.ip ?? 'unknown', bearerToken(req));
    await this.respond(req, res, issued);
  };

  /** POST /api/auth/refresh */
  readonly refresh: RequestHandler = async (req, res) => {
    const token = readRefreshToken(req);
    if (!token) throw new AppError(ErrorCode.SESSION_EXPIRED, 'Not signed in');
    try {
      await this.respond(req, res, await this.deps.auth.refresh(token));
    } catch (error) {
      // a dead cookie would only cause the same failure again
      clearRefreshCookie(res, this.deps.cookieSecure);
      throw error;
    }
  };

  /** POST /api/auth/logout */
  readonly logout: RequestHandler = async (req, res) => {
    const token = readRefreshToken(req);
    const playerUid = token ? await this.deps.auth.logout(token) : null;
    clearRefreshCookie(res, this.deps.cookieSecure);
    if (playerUid) this.deps.disconnectPlayer(playerUid);
    res.status(204).end();
  };

  private async respond(
    req: Request,
    res: Response,
    issued: IssuedSession,
    status = 200,
  ): Promise<void> {
    const rating = await this.deps.players.ratingOf(issued.player);
    const native = isNativeClient(req);
    if (issued.refresh && !native) setRefreshCookie(res, issued.refresh, this.deps.cookieSecure);
    const bodyToken = native ? issued.refresh?.token : undefined;
    res.status(status).json(AuthRepresenter.session(issued, rating, bodyToken));
  }
}
