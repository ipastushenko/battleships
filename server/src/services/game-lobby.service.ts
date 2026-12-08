import { AppError } from '../errors/app-error.js';
import { ErrorCode } from '../errors/error-codes.js';
import { randomFleet } from '../game/board.js';
import { cancel, createGameCore, placeFleet, seatSecondPlayer } from '../game/game-engine.js';
import type { Random } from '../game/random.js';
import { getPlayableRuleset, LATEST_RULES_VERSION } from '../game/rules/index.js';
import type { AiLevel, Seat } from '../models/game.model.js';
import type { Player } from '../models/player.model.js';
import type { Executor } from '../repositories/executor.js';
import type { GamePlayerRepository } from '../repositories/game-player.repository.js';
import type { GameRepository } from '../repositories/game.repository.js';
import type { RoomCodeRepository } from '../repositories/room-code.repository.js';
import { generateSecret, hashSecret } from '../utils/crypto.js';

import type { GameNotifier, GameSnapshot } from './game-notifier.js';
import { seatOf, type GameStore } from './game-store.js';
import type { RateLimitService } from './rate-limit.service.js';
import type { ReadinessGuard } from './readiness.js';
import type { Clock, RunInTransaction } from './transaction.js';

/** Waiting public games older than this are not offered by quick match. */
const QUICK_MATCH_WINDOW_MS = 24 * 60 * 60 * 1000;

export interface GameLobbyDeps {
  games: GameRepository;
  gamePlayers: GamePlayerRepository;
  roomCodes: RoomCodeRepository;
  store: GameStore;
  rateLimit: RateLimitService;
  readiness: ReadinessGuard;
  notifier: GameNotifier;
  runInTransaction: RunInTransaction;
  db: Executor;
  random: Random;
  clock: Clock;
}

export interface CreateGameInput {
  vsComputer: boolean;
  aiLevel?: AiLevel | undefined;
  isPublic?: boolean | undefined;
  rulesVersion?: number | undefined;
}

/** A seat the player now holds, plus (only when new) the secret to continue on another device. */
export interface SeatedGame {
  snapshot: GameSnapshot;
  seat: Seat;
  seatToken: string | null;
}

export type OpenResult =
  | { kind: 'seated'; snapshot: GameSnapshot; seat: Seat }
  | { kind: 'joinable'; snapshot: GameSnapshot }
  | { kind: 'full' };

/** Creating, finding and joining games. */
export class GameLobbyService {
  constructor(private readonly deps: GameLobbyDeps) {}

  /** Creates a room (or a game vs the computer). Counts against the per-IP limit. */
  async create(player: Player, ip: string, input: CreateGameInput): Promise<SeatedGame> {
    this.deps.readiness.assertReady();
    const ruleset = getPlayableRuleset(input.rulesVersion ?? LATEST_RULES_VERSION);
    if (input.vsComputer && !input.aiLevel) {
      throw new AppError(ErrorCode.VALIDATION_FAILED, 'Choose a computer level');
    }
    const seatToken = generateSecret();

    const snapshot = await this.deps.runInTransaction(async (tx) => {
      await this.deps.rateLimit.assertCanCreateGame(tx, ip);
      let core = createGameCore();
      if (input.vsComputer) {
        // the computer takes seat 2 and places its fleet right away
        core = seatSecondPlayer(core).core;
        core = placeFleet(
          ruleset,
          core,
          2,
          randomFleet(ruleset, this.deps.random),
          this.deps.random,
        ).core;
      }
      const { game } = await this.deps.games.create(tx, {
        rulesVersion: ruleset.version,
        isPublic: !input.vsComputer && (input.isPublic ?? false),
        aiLevel: input.vsComputer ? (input.aiLevel ?? null) : null,
        creatorIp: ip,
        core,
      });
      await this.deps.gamePlayers.addSeat(tx, {
        gameUid: game.uid,
        seat: 1,
        playerUid: player.uid,
        seatHash: hashSecret(seatToken),
      });
      if (!input.vsComputer) await this.deps.roomCodes.reserve(tx, game.uid);
      return this.deps.store.buildSnapshot(tx, game);
    });

    this.deps.notifier.gameChanged(snapshot, []);
    return { snapshot, seat: 1, seatToken };
  }

  /** Joins a waiting game by uid (invite link) or room code. Re-joining your own seat is fine. */
  async join(
    player: Player,
    ref: { gameUid?: string | undefined; code?: string | undefined },
  ): Promise<SeatedGame> {
    this.deps.readiness.assertReady();
    const gameUid = await this.resolveGameUid(ref);
    const seatToken = generateSecret();

    const { snapshot, value } = await this.deps.store.mutate<{ seat: Seat; isNew: boolean }>(
      gameUid,
      async ({ tx, loaded, seats }) => {
        const existing = seatOf(seats, player);
        if (existing) return { value: { seat: existing, isNew: false } };

        const { game } = loaded;
        if (game.status === 'finished' || game.status === 'cancelled') {
          throw new AppError(ErrorCode.GAME_WRONG_PHASE, 'This game is already over');
        }
        if (game.status !== 'waiting' || game.aiLevel !== null) {
          throw new AppError(ErrorCode.GAME_FULL, 'This game already has two players');
        }
        await this.deps.gamePlayers.addSeat(tx, {
          gameUid,
          seat: 2,
          playerUid: player.uid,
          seatHash: hashSecret(seatToken),
        });
        const { core, events } = seatSecondPlayer(game);
        return { core, events, value: { seat: 2, isNew: true } };
      },
    );
    return { snapshot, seat: value.seat, seatToken: value.isNew ? seatToken : null };
  }

  /**
   * An invite link was opened. Returns the player's seat if they have one (or take it over
   * with a seat token from another device), otherwise whether the game can still be joined.
   */
  async open(player: Player, gameUid: string, seatToken?: string): Promise<OpenResult> {
    this.deps.readiness.assertReady();
    const snapshot = await this.deps.store.snapshot(this.deps.db, gameUid);
    const seat = seatOf(snapshot.seats, player);
    if (seat) return { kind: 'seated', snapshot, seat };

    if (seatToken) {
      const takenOver = await this.takeOverSeat(player, gameUid, seatToken);
      if (takenOver) return takenOver;
    }
    const { game } = snapshot;
    if (game.status === 'waiting' && game.aiLevel === null) return { kind: 'joinable', snapshot };
    if (game.status === 'finished' || game.status === 'cancelled') {
      // finished games are private to their players
      throw new AppError(ErrorCode.GAME_NOT_FOUND, 'Game not found');
    }
    return { kind: 'full' };
  }

  /** Joins the oldest waiting public game, or creates a new public one to wait in. */
  async quickMatch(player: Player, ip: string): Promise<SeatedGame> {
    this.deps.readiness.assertReady();
    const since = new Date(this.deps.clock().getTime() - QUICK_MATCH_WINDOW_MS);
    const waiting = await this.deps.runInTransaction((tx) =>
      this.deps.games.claimWaitingPublic(tx, {
        rulesVersion: LATEST_RULES_VERSION,
        since,
        excludePlayerUid: player.uid,
      }),
    );
    if (waiting) {
      try {
        return await this.join(player, { gameUid: waiting.game.uid });
      } catch (error: unknown) {
        // someone else took it in the meantime: wait in a new game instead
        if (!(error instanceof AppError) || error.code !== ErrorCode.GAME_FULL) throw error;
      }
    }
    return this.create(player, ip, { vsComputer: false, isPublic: true });
  }

  /** The creator closes a game nobody joined yet. */
  async cancel(player: Player, gameUid: string): Promise<GameSnapshot> {
    this.deps.readiness.assertReady();
    const { snapshot } = await this.deps.store.mutate(gameUid, ({ loaded, seats }) => {
      if (seatOf(seats, player) !== 1)
        throw new AppError(ErrorCode.GAME_NOT_FOUND, 'Game not found');
      const { core, events } = cancel(loaded.game);
      return Promise.resolve({ core, events, value: null });
    });
    return snapshot;
  }

  /** The player's unfinished games, newest first. */
  async activeGames(player: Player): Promise<GameSnapshot[]> {
    this.deps.readiness.assertReady();
    const uids = await this.deps.gamePlayers.listActiveGameUids(this.deps.db, player.uid);
    return Promise.all(uids.map((uid) => this.deps.store.snapshot(this.deps.db, uid)));
  }

  /** Re-sends the state of a player's active games to both seats (presence changed). */
  async publishActiveGames(player: Player): Promise<GameSnapshot[]> {
    if (!this.deps.readiness.isReady()) return [];
    const uids = await this.deps.gamePlayers.listActiveGameUids(this.deps.db, player.uid);
    const snapshots: GameSnapshot[] = [];
    for (const uid of uids) snapshots.push(await this.deps.store.publish(this.deps.db, uid));
    return snapshots;
  }

  private async resolveGameUid(ref: {
    gameUid?: string | undefined;
    code?: string | undefined;
  }): Promise<string> {
    if (ref.gameUid) return ref.gameUid;
    if (ref.code) {
      const uid = await this.deps.roomCodes.resolve(this.deps.db, ref.code);
      if (uid) return uid;
    }
    throw new AppError(ErrorCode.GAME_NOT_FOUND, 'Game not found');
  }

  private async takeOverSeat(
    player: Player,
    gameUid: string,
    seatToken: string,
  ): Promise<OpenResult | null> {
    const { snapshot, value: seat } = await this.deps.store.mutate(
      gameUid,
      async ({ tx, loaded }) => {
        // a rated seat belongs to its account: sign in to that account on the other device instead
        if (loaded.game.rated) return { value: null };
        if (loaded.game.status === 'finished' || loaded.game.status === 'cancelled')
          return { value: null };
        const found = await this.deps.gamePlayers.findSeatBySeatHash(
          tx,
          gameUid,
          hashSecret(seatToken),
        );
        if (found) await this.deps.gamePlayers.reassignSeat(tx, gameUid, found, player.uid);
        return { value: found };
      },
    );
    return seat ? { kind: 'seated', snapshot, seat } : null;
  }
}
