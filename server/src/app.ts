import { createServer, type Server as HttpServer } from 'node:http';

import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import { Server as SocketServer } from 'socket.io';

import type { Env } from './config/env.js';
import { AuthController } from './controllers/http/auth.controller.js';
import { HealthController } from './controllers/http/health.controller.js';
import { LeaderboardController } from './controllers/http/leaderboard.controller.js';
import { PlayerController } from './controllers/http/player.controller.js';
import { RulesController } from './controllers/http/rules.controller.js';
import { ConnectionController } from './controllers/socket/connection.controller.js';
import { playerRoom } from './controllers/socket/game-viewer.js';
import { GameSocketController } from './controllers/socket/game.controller.js';
import {
  RankedSocketController,
  SocketRankedNotifier,
} from './controllers/socket/ranked.controller.js';
import { SocketGameNotifier } from './controllers/socket/socket-game-notifier.js';
import { DatabaseConnector } from './db/connect.js';
import { migrateToLatest } from './db/migrate.js';
import { createDb } from './db/pool.js';
import { defaultRandom } from './game/random.js';
import type { Logger } from './logger.js';
import { requireClientHeader } from './middlewares/auth-cookie.js';
import { optionalPlayer, requirePlayer } from './middlewares/http-auth.middleware.js';
import { httpErrorHandler, notFoundHandler } from './middlewares/http-error.middleware.js';
import { socketAuth } from './middlewares/socket-auth.middleware.js';
import { GamePlayerRepository } from './repositories/game-player.repository.js';
import { GameRepository } from './repositories/game.repository.js';
import { LockRepository } from './repositories/lock.repository.js';
import { MoveRepository } from './repositories/move.repository.js';
import { PartitionRepository } from './repositories/partition.repository.js';
import { PlayerRepository } from './repositories/player.repository.js';
import { RankedQueueRepository } from './repositories/ranked-queue.repository.js';
import { RatingRepository } from './repositories/rating.repository.js';
import { RoomCodeRepository } from './repositories/room-code.repository.js';
import { SessionRepository } from './repositories/session.repository.js';
import { createHttpRouter } from './routes/http.routes.js';
import { AuthService } from './services/auth.service.js';
import { GameClockService, deadlinePolicy } from './services/game-clock.service.js';
import { GameLobbyService } from './services/game-lobby.service.js';
import { GameLock } from './services/game-lock.js';
import { GamePlayService } from './services/game-play.service.js';
import { GameStore } from './services/game-store.js';
import { createGoogleVerifier } from './services/google-identity.js';
import { HousekeepingService } from './services/housekeeping.service.js';
import { LeaderboardService } from './services/leaderboard.service.js';
import { PartitionMaintenanceService } from './services/partition-maintenance.service.js';
import { PlayerService } from './services/player.service.js';
import { PresenceService } from './services/presence.service.js';
import { RankedMatchmakingService } from './services/ranked-matchmaking.service.js';
import { RateLimitService } from './services/rate-limit.service.js';
import { RatingService } from './services/rating.service.js';
import { createReadinessGuard } from './services/readiness.js';
import { SignUpLimiter } from './services/sign-up-limiter.js';
import { AccessTokenService } from './services/token.service.js';
import type { Clock, RunInTransaction } from './services/transaction.js';

export interface App {
  httpServer: HttpServer;
  io: SocketServer;
  /** Starts background work (database connection loop). */
  start: () => void;
  /** Stops accepting connections and releases resources. */
  close: () => Promise<void>;
}

/** Composition root: creates every component and wires dependencies by hand. */
export function createApp(env: Env, logger: Logger): App {
  // --- infrastructure
  const { pool, db } = createDb(env, logger);
  const clock: Clock = () => new Date();
  const runInTransaction: RunInTransaction = (work) => db.transaction().execute((tx) => work(tx));
  const partitionMaintenance = new PartitionMaintenanceService({
    partitions: new PartitionRepository(db),
    logger,
  });
  // the connector is created last (it starts background jobs); checks read it lazily
  const readiness = createReadinessGuard(() => connector.isReady());

  // --- repositories and services
  const players = new PlayerRepository(db);
  const ratings = new RatingRepository(db);
  const ratingService = new RatingService(ratings);
  const playerService = new PlayerService({ players, ratings, readiness });
  const authService = new AuthService({
    players,
    sessions: new SessionRepository(db),
    ratings,
    tokens: new AccessTokenService(env.JWT_SECRET, env.ACCESS_TOKEN_TTL_SEC, clock),
    google: env.GOOGLE_CLIENT_ID ? createGoogleVerifier(env.GOOGLE_CLIENT_ID) : null,
    devLoginEnabled: env.DEV_LOGIN_ENABLED,
    refreshTtlDays: env.REFRESH_TOKEN_TTL_DAYS,
    signUpLimiter: new SignUpLimiter(env.AUTH_CREATE_LIMIT, env.AUTH_CREATE_WINDOW_SEC, clock),
    runInTransaction,
    readiness,
    clock,
  });
  if (env.DEV_LOGIN_ENABLED) logger.warn('Dev sign-in is enabled (local testing only)');
  const games = new GameRepository();
  const gamePlayers = new GamePlayerRepository();
  const roomCodes = new RoomCodeRepository();
  const presence = new PresenceService();

  // --- HTTP
  const healthController = new HealthController({
    checkHealth: async () => {
      const up = connector.isReady() && (await connector.ping());
      return { ok: up, db: up ? 'up' : 'down' };
    },
  });
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY);
  // credentials: the refresh token travels in an httpOnly cookie
  app.use(cors({ origin: env.CORS_ORIGINS, credentials: true }));
  app.use(express.json({ limit: '32kb' }));
  app.use(cookieParser());
  app.use(
    '/api',
    createHttpRouter(
      {
        health: healthController,
        auth: new AuthController({
          auth: authService,
          players: playerService,
          cookieSecure: env.COOKIE_SECURE,
          disconnectPlayer: (playerUid) => {
            io.in(playerRoom(playerUid)).disconnectSockets(true);
          },
        }),
        player: new PlayerController(playerService),
        rules: new RulesController(),
        leaderboard: new LeaderboardController(new LeaderboardService({ ratings, readiness, db })),
      },
      {
        requirePlayer: requirePlayer(authService),
        optionalPlayer: optionalPlayer(authService),
        requireClientHeader: requireClientHeader(),
      },
    ),
  );
  app.use(notFoundHandler());
  app.use(httpErrorHandler(logger));

  // --- sockets
  const httpServer = createServer(app);
  const io = new SocketServer(httpServer, {
    cors: { origin: env.CORS_ORIGINS, credentials: true },
  });
  const notifier = new SocketGameNotifier(io, presence);
  const store = new GameStore({
    games,
    gamePlayers,
    moves: new MoveRepository(),
    roomCodes,
    runInTransaction,
    lock: new GameLock(),
    notifier,
    clock,
    ratings: ratingService,
    deadlines: deadlinePolicy({
      placementSec: env.RANKED_PLACEMENT_SEC,
      turnSec: env.RANKED_TURN_SEC,
    }),
  });
  const lobby = new GameLobbyService({
    games,
    gamePlayers,
    roomCodes,
    store,
    rateLimit: new RateLimitService({
      games,
      locks: new LockRepository(),
      limit: env.GAME_CREATE_LIMIT,
      windowSec: env.GAME_CREATE_WINDOW_SEC,
      clock,
    }),
    readiness,
    notifier,
    runInTransaction,
    db,
    random: defaultRandom,
    clock,
  });
  const play = new GamePlayService({
    store,
    presence,
    readiness,
    random: defaultRandom,
    logger,
    schedule: (task, delayMs) => {
      setTimeout(() => void task(), delayMs);
    },
  });
  const housekeeping = new HousekeepingService({
    games,
    store,
    db,
    logger,
    clock,
    purgeSessions: () => authService.purgeExpiredSessions(),
  });

  const gameClock = new GameClockService({ games, store, db, logger, clock });
  const matchmaking = new RankedMatchmakingService({
    queue: new RankedQueueRepository(),
    ratings,
    games,
    gamePlayers,
    locks: new LockRepository(),
    notifier: new SocketRankedNotifier(io),
    readiness,
    runInTransaction,
    db,
    logger,
    clock,
    placementSec: env.RANKED_PLACEMENT_SEC,
  });

  io.use(socketAuth(authService));
  new ConnectionController({
    lobby,
    play,
    players: playerService,
    presence,
    games: new GameSocketController({ lobby, play, presence, logger, trustProxy: env.TRUST_PROXY }),
    ranked: new RankedSocketController(matchmaking, logger),
    matchmaking,
    logger,
  }).register(io);

  // --- database connection loop: migrations and background jobs run once it connects
  const connector = new DatabaseConnector({
    db,
    logger,
    retryMaxMs: env.DB_CONNECT_RETRY_MAX_MS,
    onFirstConnect: async () => {
      await migrateToLatest(db, logger);
      await partitionMaintenance.runOnce();
      partitionMaintenance.startDaily();
      await housekeeping.runOnce();
      housekeeping.startHourly();
      await matchmaking.reset();
      matchmaking.start();
      gameClock.start();
    },
  });

  return {
    httpServer,
    io,
    start: () => {
      connector.start();
    },
    close: async () => {
      connector.stop();
      partitionMaintenance.stop();
      housekeeping.stop();
      matchmaking.stop();
      gameClock.stop();
      await io.close();
      await pool.end();
    },
  };
}
