import type { RequestHandler } from 'express';

import { listRulesets } from '../../game/rules/index.js';
import { RulesRepresenter } from '../../representers/rules.representer.js';

/** GET /api/rules — every rules version (playable and legacy) with its descriptor. */
export class RulesController {
  readonly list: RequestHandler = (_req, res) => {
    res.json(RulesRepresenter.list(listRulesets()));
  };
}
