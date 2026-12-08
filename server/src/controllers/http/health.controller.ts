import type { RequestHandler } from 'express';

import { representHealth, type HealthStatus } from '../../representers/health.representer.js';

export interface HealthControllerDeps {
  /** Returns the current health of the server and its dependencies. */
  checkHealth: () => Promise<HealthStatus>;
}

export class HealthController {
  constructor(private readonly deps: HealthControllerDeps) {}

  /** GET /api/health — 200 when everything is up, 503 while a dependency is down. */
  readonly get: RequestHandler = async (_req, res) => {
    const health = await this.deps.checkHealth();
    res.status(health.ok ? 200 : 503).json(representHealth(health));
  };
}
