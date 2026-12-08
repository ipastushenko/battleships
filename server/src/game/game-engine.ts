import { AppError } from '../errors/app-error.js';
import { ErrorCode } from '../errors/error-codes.js';
import type { Coord } from '../models/coord.model.js';
import type { GameCore, GameStatus, Seat, SeatState } from '../models/game.model.js';
import type { Ship, ShipPlacement } from '../models/ship.model.js';
import type { Shot, ShotResult } from '../models/shot.model.js';

import { autoMarkedCells, isShipSunk, validateFleet } from './board.js';
import { coordKey, inBounds } from './coords.js';
import { pick, type Random } from './random.js';
import type { Ruleset } from './rules/index.js';

/*
 * The rules engine: pure functions (state, action) → new state + events.
 * No IO, no clocks; randomness is injected. Inputs are never mutated.
 */

export type GameEvent =
  | { type: 'seatJoined'; seat: Seat }
  | { type: 'seatReady'; seat: Seat }
  | { type: 'battleStarted'; turn: Seat }
  | {
      type: 'shot';
      seq: number;
      seat: Seat;
      x: number;
      y: number;
      result: ShotResult;
      sunkShip: Ship | null;
      autoMarked: Coord[];
      nextTurn: Seat | null;
    }
  | {
      type: 'gameFinished';
      winnerSeat: Seat | null;
      reason: NonNullable<GameCore['finishReason']>;
    };

export interface EngineResult {
  core: GameCore;
  events: GameEvent[];
}

export function otherSeat(seat: Seat): Seat {
  return seat === 1 ? 2 : 1;
}

function emptySeat(): SeatState {
  return { ready: false, ships: [], shotsReceived: [] };
}

function cloneCore(core: GameCore): GameCore {
  return structuredClone(core);
}

function assertStatus(core: GameCore, allowed: readonly GameStatus[], action: string): void {
  if (!allowed.includes(core.status)) {
    throw new AppError(
      ErrorCode.GAME_WRONG_PHASE,
      `Cannot ${action} while the game is ${core.status}`,
    );
  }
}

/** A new game with only the creator (seat 1). */
export function createGameCore(): GameCore {
  return {
    status: 'waiting',
    turn: null,
    seats: { 1: emptySeat(), 2: emptySeat() },
    winnerSeat: null,
    finishReason: null,
    moveCount: 0,
  };
}

/** The second seat is taken (player joined or computer assigned): fleets can be placed. */
export function seatSecondPlayer(core: GameCore): EngineResult {
  assertStatus(core, ['waiting'], 'join');
  const next = cloneCore(core);
  next.status = 'placement';
  return { core: next, events: [{ type: 'seatJoined', seat: 2 }] };
}

/** Places and confirms a seat's fleet. When both seats are ready, the battle starts. */
export function placeFleet(
  ruleset: Ruleset,
  core: GameCore,
  seat: Seat,
  placements: readonly ShipPlacement[],
  random: Random,
): EngineResult {
  assertStatus(core, ['placement'], 'place ships');
  if (core.seats[seat].ready) {
    throw new AppError(ErrorCode.GAME_WRONG_PHASE, 'Your fleet is already placed');
  }
  const ships = validateFleet(ruleset, placements);
  const next = cloneCore(core);
  next.seats[seat] = { ready: true, ships, shotsReceived: [] };
  const events: GameEvent[] = [{ type: 'seatReady', seat }];

  if (next.seats[1].ready && next.seats[2].ready) {
    next.status = 'playing';
    next.turn = pick(random, [1, 2] as const);
    events.push({ type: 'battleStarted', turn: next.turn });
  }
  return { core: next, events };
}

/** Whether a cell on `target`'s board can still be shot. */
export function isCellOpen(ruleset: Ruleset, target: SeatState, cell: Coord): boolean {
  const key = coordKey(cell);
  if (target.shotsReceived.some((shot) => coordKey(shot) === key)) return false;
  return !autoMarkedCells(ruleset, target).some((marked) => coordKey(marked) === key);
}

/** The seat whose turn it is fires at the opponent's board. */
export function shoot(ruleset: Ruleset, core: GameCore, seat: Seat, cell: Coord): EngineResult {
  assertStatus(core, ['playing'], 'shoot');
  if (core.turn !== seat) throw new AppError(ErrorCode.NOT_YOUR_TURN, "It's not your turn");
  if (!inBounds(cell, ruleset.boardSize)) {
    throw new AppError(ErrorCode.VALIDATION_FAILED, 'The cell is outside the board');
  }
  const targetSeat = otherSeat(seat);
  if (!isCellOpen(ruleset, core.seats[targetSeat], cell)) {
    throw new AppError(ErrorCode.CELL_ALREADY_SHOT, 'This cell was already shot');
  }

  const next = cloneCore(core);
  const target = next.seats[targetSeat];
  const markedBefore = new Set(autoMarkedCells(ruleset, target).map(coordKey));
  const seq = next.moveCount + 1;
  const hitShip = target.ships.find((ship) =>
    ship.cells.some((c) => coordKey(c) === coordKey(cell)),
  );

  const shot: Shot = { x: cell.x, y: cell.y, seq, result: hitShip ? 'hit' : 'miss' };
  target.shotsReceived.push(shot);
  let sunkShip: Ship | null = null;
  if (hitShip && isShipSunk(hitShip, target.shotsReceived)) {
    shot.result = 'sunk';
    sunkShip = hitShip;
  }
  next.moveCount = seq;

  const autoMarked = sunkShip
    ? autoMarkedCells(ruleset, target).filter((c) => !markedBefore.has(coordKey(c)))
    : [];
  const events: GameEvent[] = [];
  const allSunk = target.ships.every((ship) => isShipSunk(ship, target.shotsReceived));

  if (allSunk) {
    next.status = 'finished';
    next.turn = null;
    next.winnerSeat = seat;
    next.finishReason = 'all_sunk';
  } else if (shot.result === 'miss' || !ruleset.extraShotOnHit) {
    next.turn = targetSeat;
  }

  events.push({
    type: 'shot',
    seq,
    seat,
    x: cell.x,
    y: cell.y,
    result: shot.result,
    sunkShip,
    autoMarked,
    nextTurn: next.turn,
  });
  if (allSunk) events.push({ type: 'gameFinished', winnerSeat: seat, reason: 'all_sunk' });
  return { core: next, events };
}

/** The seat gives up; the opponent wins. */
export function resign(core: GameCore, seat: Seat): EngineResult {
  assertStatus(core, ['placement', 'playing'], 'resign');
  const next = cloneCore(core);
  const winnerSeat = otherSeat(seat);
  next.status = 'finished';
  next.turn = null;
  next.winnerSeat = winnerSeat;
  next.finishReason = 'resigned';
  return { core: next, events: [{ type: 'gameFinished', winnerSeat, reason: 'resigned' }] };
}

/** The creator cancels before anyone joined. */
export function cancel(core: GameCore): EngineResult {
  assertStatus(core, ['waiting'], 'cancel');
  const next = cloneCore(core);
  next.status = 'cancelled';
  next.finishReason = 'cancelled';
  return { core: next, events: [{ type: 'gameFinished', winnerSeat: null, reason: 'cancelled' }] };
}

/** Housekeeping: a game nobody touched for too long ends without a winner. */
export function abandon(core: GameCore): EngineResult {
  if (core.status === 'waiting') return cancel(core);
  assertStatus(core, ['placement', 'playing'], 'abandon');
  const next = cloneCore(core);
  next.status = 'finished';
  next.turn = null;
  next.winnerSeat = null;
  next.finishReason = 'abandoned';
  return { core: next, events: [{ type: 'gameFinished', winnerSeat: null, reason: 'abandoned' }] };
}

/**
 * Rated games: time ran out. The loser is the seat that didn't act in time; with no
 * loser (nobody placed their fleet) the game is cancelled without a result.
 */
export function timeout(core: GameCore, loserSeat: Seat | null): EngineResult {
  assertStatus(core, ['placement', 'playing'], 'time out');
  const next = cloneCore(core);
  next.turn = null;
  next.finishReason = 'timeout';
  if (loserSeat === null) {
    next.status = 'cancelled';
    next.winnerSeat = null;
    return { core: next, events: [{ type: 'gameFinished', winnerSeat: null, reason: 'timeout' }] };
  }
  const winnerSeat = otherSeat(loserSeat);
  next.status = 'finished';
  next.winnerSeat = winnerSeat;
  return { core: next, events: [{ type: 'gameFinished', winnerSeat, reason: 'timeout' }] };
}
