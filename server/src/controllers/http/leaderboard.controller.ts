import type { RequestHandler } from 'express';

import { LeaderboardRepresenter } from '../../representers/leaderboard.representer.js';
import type { LeaderboardService } from '../../services/leaderboard.service.js';
import { leaderboardQuerySchema } from '../../validators/leaderboard.validators.js';
import { validate } from '../../validators/validate.js';

export class LeaderboardController {
  constructor(private readonly leaderboard: LeaderboardService) {}

  /** GET /api/leaderboard — public; with a token, also the viewer's own place. */
  readonly get: RequestHandler = async (req, res) => {
    const { limit } = validate(leaderboardQuerySchema, req.query);
    const viewer = res.locals.player ?? null;
    res.json(LeaderboardRepresenter.body(await this.leaderboard.get(limit, viewer)));
  };
}
