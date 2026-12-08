import type { RequestHandler } from 'express';

import { authenticatedPlayer } from '../../middlewares/http-auth.middleware.js';
import { PlayerRepresenter } from '../../representers/player.representer.js';
import type { PlayerService } from '../../services/player.service.js';
import { renamePlayerSchema } from '../../validators/player.validators.js';
import { validate } from '../../validators/validate.js';

export class PlayerController {
  constructor(private readonly players: PlayerService) {}

  /** GET /api/players/me */
  readonly me: RequestHandler = async (_req, res) => {
    const player = authenticatedPlayer(res);
    res.json(PlayerRepresenter.self(player, await this.players.ratingOf(player)));
  };

  /** PUT /api/players/me — change nickname. */
  readonly rename: RequestHandler = async (req, res) => {
    const { nickname } = validate(renamePlayerSchema, req.body);
    const player = await this.players.rename(authenticatedPlayer(res), nickname);
    res.json(PlayerRepresenter.self(player, await this.players.ratingOf(player)));
  };
}
