import { AppError } from '../errors/app-error.js';
import { ErrorCode } from '../errors/error-codes.js';
import { createGameCore, seatSecondPlayer } from '../game/game-engine.js';
import { pairQueue, ratingWindow, waitedSec, type QueueEntry } from '../game/rating/matchmaking.js';
import { LATEST_RULES_VERSION, getPlayableRuleset } from '../game/rules/index.js';
import type { Logger } from '../logger.js';
import type { Player } from '../models/player.model.js';
import type { QueueStatus } from '../models/ranked.model.js';
import type { Executor } from '../repositories/executor.js';
import type { GamePlayerRepository } from '../repositories/game-player.repository.js';
import type { GameRepository } from '../repositories/game.repository.js';
import type { LockRepository } from '../repositories/lock.repository.js';
import type { RankedQueueRepository } from '../repositories/ranked-queue.repository.js';
import type { RatingRepository } from '../repositories/rating.repository.js';
import { generateSecret, hashSecret } from '../utils/crypto.js';

import type { ReadinessGuard } from './readiness.js';
import type { Clock, RunInTransaction } from './transaction.js';

const QUEUE_LOCK = 'ranked-queue';
const SWEEP_INTERVAL_MS = 2_000;
/** Ranked games have no creator's address; the column is required. */
const NO_CREATOR_IP = '0.0.0.0';

export type { QueueStatus };

/** Tells players about their search. Implemented by the socket layer. */
export interface RankedNotifier {
  matched: (playerUid: string, gameUid: string) => void;
  status: (playerUid: string, status: QueueStatus) => void;
}

export interface RankedMatchmakingDeps {
  queue: RankedQueueRepository;
  ratings: RatingRepository;
  games: GameRepository;
  gamePlayers: GamePlayerRepository;
  locks: LockRepository;
  notifier: RankedNotifier;
  readiness: ReadinessGuard;
  runInTransaction: RunInTransaction;
  db: Executor;
  logger: Logger;
  clock: Clock;
  placementSec: number;
}

function statusOf(entry: QueueEntry, now: Date): QueueStatus {
  const waited = waitedSec(entry, now);
  return { waitingSec: waited, window: ratingWindow(waited) };
}

/**
 * The ranked queue: accounts search, and players of similar rating are paired into a rated
 * game (already in placement). Kept in the database, so it survives restarts.
 */
export class RankedMatchmakingService {
  private timer: NodeJS.Timeout | undefined;
  private running = false;

  constructor(private readonly deps: RankedMatchmakingDeps) {}

  async join(player: Player): Promise<QueueStatus> {
    this.deps.readiness.assertReady();
    if (player.kind !== 'account') {
      throw new AppError(ErrorCode.ACCOUNT_REQUIRED, 'Sign in to play ranked games');
    }
    await this.deps.ratings.ensure(player.uid);
    const rating = await this.deps.ratings.find(player.uid);
    const entry = await this.deps.queue.join(this.deps.db, player.uid, rating?.rating ?? 0);
    await this.matchNow();
    return statusOf(entry, this.deps.clock());
  }

  /** Leaves the queue; returns false if the player wasn't searching. */
  async leave(playerUid: string): Promise<boolean> {
    if (!this.deps.readiness.isReady()) return false;
    return this.deps.queue.leave(this.deps.db, playerUid);
  }

  /** Pairs whoever can be paired, then tells the rest how their search is going. */
  async sweep(): Promise<void> {
    await this.matchNow();
    const now = this.deps.clock();
    for (const entry of await this.deps.queue.list(this.deps.db)) {
      this.deps.notifier.status(entry.playerUid, statusOf(entry, now));
    }
  }

  /** Creates games for every acceptable pair. Returns the new games' uids. */
  async matchNow(): Promise<string[]> {
    const created = await this.deps.runInTransaction(async (tx) => {
      // one matcher at a time, across server instances
      await this.deps.locks.lockForTransaction(tx, QUEUE_LOCK);
      const pairs = pairQueue(await this.deps.queue.list(tx), this.deps.clock());
      const games: { gameUid: string; players: string[] }[] = [];
      for (const [a, b] of pairs) {
        await this.deps.queue.removeMany(tx, [a.playerUid, b.playerUid]);
        games.push({
          gameUid: await this.createRatedGame(tx, a.playerUid, b.playerUid),
          players: [a.playerUid, b.playerUid],
        });
      }
      return games;
    });
    for (const { gameUid, players } of created) {
      this.deps.logger.info({ gameUid }, 'Ranked match created');
      for (const playerUid of players) this.deps.notifier.matched(playerUid, gameUid);
    }
    return created.map((g) => g.gameUid);
  }

  /** At start-up: searches of the previous run have no open connection any more. */
  async reset(): Promise<void> {
    await this.deps.queue.clear(this.deps.db);
  }

  start(): void {
    this.timer = setInterval(() => {
      if (this.running || !this.deps.readiness.isReady()) return;
      this.running = true;
      this.sweep()
        .catch((error: unknown) => {
          this.deps.logger.error({ err: error }, 'Ranked queue sweep failed');
        })
        .finally(() => {
          this.running = false;
        });
    }, SWEEP_INTERVAL_MS);
    this.timer.unref();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private async createRatedGame(tx: Executor, first: string, second: string): Promise<string> {
    const ruleset = getPlayableRuleset(LATEST_RULES_VERSION);
    const now = this.deps.clock();
    const { game } = await this.deps.games.create(tx, {
      rulesVersion: ruleset.version,
      isPublic: false,
      aiLevel: null,
      rated: true,
      deadlineAt: new Date(now.getTime() + this.deps.placementSec * 1000),
      creatorIp: NO_CREATOR_IP,
      core: seatSecondPlayer(createGameCore()).core,
    });
    // who sits first doesn't matter: the first shot is drawn when the battle starts
    for (const [seat, playerUid] of [
      [1, first],
      [2, second],
    ] as const) {
      // nobody receives this secret: a rated seat can't be handed to another player
      await this.deps.gamePlayers.addSeat(tx, {
        gameUid: game.uid,
        seat,
        playerUid,
        seatHash: hashSecret(generateSecret()),
      });
    }
    return game.uid;
  }
}
