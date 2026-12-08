import { AppError } from '../errors/app-error.js';
import { ErrorCode } from '../errors/error-codes.js';
import { getStrategy } from '../game/ai/index.js';
import { otherSeat, placeFleet, resign, shoot } from '../game/game-engine.js';
import { targetBoardView } from '../game/player-view.js';
import type { Random } from '../game/random.js';
import { getRuleset } from '../game/rules/index.js';
import type { Logger } from '../logger.js';
import type { Coord } from '../models/coord.model.js';
import type { Game, Seat } from '../models/game.model.js';
import type { Player } from '../models/player.model.js';
import type { ShipPlacement } from '../models/ship.model.js';
import type { SeatPlayer } from '../repositories/game-player.repository.js';

import type { GameSnapshot } from './game-notifier.js';
import { seatOf, type GameStore } from './game-store.js';
import type { PresenceService } from './presence.service.js';
import type { ReadinessGuard } from './readiness.js';

/** Delay between computer shots, so players can follow them. */
export const COMPUTER_SHOT_DELAY_MS = 600;
const COMPUTER_SEAT: Seat = 2;

/** Runs `task` after `delayMs`. The task never rejects (it logs its own errors). */
export type Scheduler = (task: () => Promise<void>, delayMs: number) => void;

export interface GamePlayDeps {
  store: GameStore;
  presence: PresenceService;
  readiness: ReadinessGuard;
  random: Random;
  logger: Logger;
  schedule: Scheduler;
}

function requireSeat(seats: readonly SeatPlayer[], player: Player): Seat {
  const seat = seatOf(seats, player);
  // don't reveal that the game exists to outsiders
  if (!seat) throw new AppError(ErrorCode.GAME_NOT_FOUND, 'Game not found');
  return seat;
}

function computerToMove(game: Game): boolean {
  return game.aiLevel !== null && game.status === 'playing' && game.turn === COMPUTER_SEAT;
}

/** Playing a game: placing fleets, shooting, resigning, and the computer's turns. */
export class GamePlayService {
  private readonly pendingComputerTurns = new Set<string>();

  constructor(private readonly deps: GamePlayDeps) {}

  async placeFleet(
    player: Player,
    gameUid: string,
    ships: readonly ShipPlacement[],
  ): Promise<GameSnapshot> {
    this.deps.readiness.assertReady();
    const { snapshot } = await this.deps.store.mutate(gameUid, ({ loaded, seats }) => {
      const seat = requireSeat(seats, player);
      const ruleset = getRuleset(loaded.game.rulesVersion);
      const { core, events } = placeFleet(ruleset, loaded.game, seat, ships, this.deps.random);
      return Promise.resolve({ core, events, value: null });
    });
    this.scheduleComputerIfNeeded(snapshot.game);
    return snapshot;
  }

  async shoot(player: Player, gameUid: string, cell: Coord): Promise<GameSnapshot> {
    this.deps.readiness.assertReady();
    const { snapshot } = await this.deps.store.mutate(gameUid, ({ loaded, seats }) => {
      const seat = requireSeat(seats, player);
      const opponent = seats.find((s) => s.seat === otherSeat(seat));
      // rated games run on the clock instead: an absent opponent loses on time
      if (!loaded.game.rated && opponent && !this.deps.presence.isOnline(opponent.player.uid)) {
        throw new AppError(
          ErrorCode.OPPONENT_OFFLINE,
          'Your opponent is offline, wait for them to return',
        );
      }
      const ruleset = getRuleset(loaded.game.rulesVersion);
      const { core, events } = shoot(ruleset, loaded.game, seat, cell);
      return Promise.resolve({ core, events, value: null });
    });
    this.scheduleComputerIfNeeded(snapshot.game);
    return snapshot;
  }

  async resign(player: Player, gameUid: string): Promise<GameSnapshot> {
    this.deps.readiness.assertReady();
    const { snapshot } = await this.deps.store.mutate(gameUid, ({ loaded, seats }) => {
      const { core, events } = resign(loaded.game, requireSeat(seats, player));
      return Promise.resolve({ core, events, value: null });
    });
    return snapshot;
  }

  /** Plays one computer shot; schedules the next one while the computer keeps its turn. */
  async playComputerTurn(gameUid: string): Promise<void> {
    const { snapshot } = await this.deps.store.mutate(gameUid, ({ loaded }) => {
      const { game } = loaded;
      if (!computerToMove(game) || !game.aiLevel) return Promise.resolve({ value: null });
      const ruleset = getRuleset(game.rulesVersion);
      const target = targetBoardView(ruleset, game, COMPUTER_SEAT);
      const cell = getStrategy(game.aiLevel).chooseShot(ruleset, target, this.deps.random);
      const { core, events } = shoot(ruleset, game, COMPUTER_SEAT, cell);
      return Promise.resolve({ core, events, value: null });
    });
    this.scheduleComputerIfNeeded(snapshot.game);
  }

  /** Resumes computer turns after a restart (games are stored, timers are not). */
  resumeComputerTurn(game: Game): void {
    this.scheduleComputerIfNeeded(game);
  }

  private scheduleComputerIfNeeded(game: Game): void {
    // one pending computer shot per game, even if several triggers arrive
    if (!computerToMove(game) || this.pendingComputerTurns.has(game.uid)) return;
    this.pendingComputerTurns.add(game.uid);
    this.deps.schedule(async () => {
      this.pendingComputerTurns.delete(game.uid);
      try {
        await this.playComputerTurn(game.uid);
      } catch (error: unknown) {
        this.deps.logger.error({ err: error, gameUid: game.uid }, 'Computer turn failed');
      }
    }, COMPUTER_SHOT_DELAY_MS);
  }
}
