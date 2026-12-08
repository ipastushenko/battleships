import { Router, type RequestHandler } from 'express';

import type { AuthController } from '../controllers/http/auth.controller.js';
import type { HealthController } from '../controllers/http/health.controller.js';
import type { LeaderboardController } from '../controllers/http/leaderboard.controller.js';
import type { PlayerController } from '../controllers/http/player.controller.js';
import type { RulesController } from '../controllers/http/rules.controller.js';

export interface HttpControllers {
  health: HealthController;
  auth: AuthController;
  player: PlayerController;
  rules: RulesController;
  leaderboard: LeaderboardController;
}

export interface HttpMiddlewares {
  requirePlayer: RequestHandler;
  optionalPlayer: RequestHandler;
  requireClientHeader: RequestHandler;
}

/** Maps HTTP paths to controller handlers. No logic here. */
export function createHttpRouter(
  controllers: HttpControllers,
  middlewares: HttpMiddlewares,
): Router {
  const router = Router();
  router.get('/health', controllers.health.get);
  router.get('/rules', controllers.rules.list);
  router.get('/leaderboard', middlewares.optionalPlayer, controllers.leaderboard.get);

  const auth = Router();
  auth.use(middlewares.requireClientHeader);
  auth.post('/guest', controllers.auth.guest);
  auth.post('/google', controllers.auth.google);
  auth.post('/dev', controllers.auth.dev);
  auth.post('/refresh', controllers.auth.refresh);
  auth.post('/logout', controllers.auth.logout);
  router.use('/auth', auth);

  router.get('/players/me', middlewares.requirePlayer, controllers.player.me);
  router.put('/players/me', middlewares.requirePlayer, controllers.player.rename);
  return router;
}
