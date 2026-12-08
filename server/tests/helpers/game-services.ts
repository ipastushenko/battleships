import { randomUUID } from 'node:crypto';

import type { Db } from '../../src/db/pool.js';
import type { GameEvent } from '../../src/game/game-engine.js';
import { seededRandom } from '../../src/game/random.js';
import { GamePlayerRepository } from '../../src/repositories/game-player.repository.js';
import { GameRepository } from '../../src/repositories/game.repository.js';
import { LockRepository } from '../../src/repositories/lock.repository.js';
import { MoveRepository } from '../../src/repositories/move.repository.js';
import { PlayerRepository } from '../../src/repositories/player.repository.js';
import { RankedQueueRepository } from '../../src/repositories/ranked-queue.repository.js';
import { RatingRepository } from '../../src/repositories/rating.repository.js';
import { RoomCodeRepository } from '../../src/repositories/room-code.repository.js';
import { GameClockService, deadlinePolicy } from '../../src/services/game-clock.service.js';
import { GameLobbyService } from '../../src/services/game-lobby.service.js';
import { GameLock } from '../../src/services/game-lock.js';
import type { GameNotifier, GameSnapshot } from '../../src/services/game-notifier.js';
import { GamePlayService } from '../../src/services/game-play.service.js';
import { GameStore } from '../../src/services/game-store.js';
import { HousekeepingService } from '../../src/services/housekeeping.service.js';
import { PresenceService } from '../../src/services/presence.service.js';
import {
  RankedMatchmakingService,
  type QueueStatus,
  type RankedNotifier,
} from '../../src/services/ranked-matchmaking.service.js';
import { RateLimitService } from '../../src/services/rate-limit.service.js';
import { RatingService } from '../../src/services/rating.service.js';
import { createReadinessGuard } from '../../src/services/readiness.js';
import type { RunInTransaction } from '../../src/services/transaction.js';

import { testLogger } from './test-logger.js';

export class RecordingNotifier implements GameNotifier {
  readonly calls: { snapshot: GameSnapshot; events: readonly GameEvent[] }[] = [];

  gameChanged(snapshot: GameSnapshot, events: readonly GameEvent[]): void {
    this.calls.push({ snapshot, events });
  }
}

export class RecordingRankedNotifier implements RankedNotifier {
  readonly matches: { playerUid: string; gameUid: string }[] = [];
  readonly statuses: { playerUid: string; status: QueueStatus }[] = [];

  matched(playerUid: string, gameUid: string): void {
    this.matches.push({ playerUid, gameUid });
  }

  status(playerUid: string, status: QueueStatus): void {
    this.statuses.push({ playerUid, status });
  }
}

export const TEST_PLACEMENT_SEC = 120;
export const TEST_TURN_SEC = 60;

export interface GameServicesOptions {
  createLimit?: number;
}

/** All game services wired against a real database, with a controllable clock. */
export function createGameServices(db: Db, options: GameServicesOptions = {}) {
  const now = { value: Date.now() };
  const clock = (): Date => new Date(now.value);
  const random = seededRandom(42);
  const readiness = createReadinessGuard(() => true);
  const runInTransaction: RunInTransaction = (work) => db.transaction().execute((tx) => work(tx));
  const notifier = new RecordingNotifier();
  const presence = new PresenceService();
  const scheduled: (() => Promise<void>)[] = [];
  const games = new GameRepository();
  const gamePlayers = new GamePlayerRepository();
  const roomCodes = new RoomCodeRepository();
  const ratings = new RatingRepository(db);
  const ratingService = new RatingService(ratings);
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
    deadlines: deadlinePolicy({ placementSec: TEST_PLACEMENT_SEC, turnSec: TEST_TURN_SEC }),
  });
  const lobby = new GameLobbyService({
    games,
    gamePlayers,
    roomCodes,
    store,
    rateLimit: new RateLimitService({
      games,
      locks: new LockRepository(),
      limit: options.createLimit ?? 100,
      windowSec: 300,
      clock,
    }),
    readiness,
    notifier,
    runInTransaction,
    db,
    random,
    clock,
  });
  const play = new GamePlayService({
    store,
    presence,
    readiness,
    random,
    logger: testLogger(),
    schedule: (task) => {
      scheduled.push(task);
    },
  });
  const housekeeping = new HousekeepingService({ games, store, db, logger: testLogger(), clock });
  const players = new PlayerRepository(db);
  const rankedNotifier = new RecordingRankedNotifier();
  const matchmaking = new RankedMatchmakingService({
    queue: new RankedQueueRepository(),
    ratings,
    games,
    gamePlayers,
    locks: new LockRepository(),
    notifier: rankedNotifier,
    readiness,
    runInTransaction,
    db,
    logger: testLogger(),
    clock,
    placementSec: TEST_PLACEMENT_SEC,
  });
  const gameClock = new GameClockService({ games, store, db, logger: testLogger(), clock });

  /** Creates a guest player and marks them online. */
  async function player(nickname: string) {
    const created = await players.createGuest(nickname);
    presence.connected(created.uid);
    return created;
  }

  /** Creates an account (with a rating row) and marks it online. */
  async function account(nickname: string) {
    const created = await players.createAccount(nickname, `test:${randomUUID()}`);
    await ratings.ensure(created.uid);
    presence.connected(created.uid);
    return created;
  }

  return {
    lobby,
    play,
    housekeeping,
    presence,
    notifier,
    scheduled,
    now,
    player,
    account,
    ratings,
    ratingService,
    store,
    matchmaking,
    rankedNotifier,
    gameClock,
  };
}
