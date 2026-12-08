import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { DbHandles } from '../../../src/db/pool.js';
import { ErrorCode } from '../../../src/errors/error-codes.js';
import type { Player } from '../../../src/models/player.model.js';
import type { GameSnapshot } from '../../../src/services/game-notifier.js';
import { fixedFleetV1 } from '../../helpers/fleets.js';
import { createGameServices } from '../../helpers/game-services.js';
import { createTestDb, hasTestDatabase } from '../../helpers/test-db.js';

const IP = '203.0.113.7';
const FLEET_CELLS = fixedFleetV1().flatMap((ship) => ship.cells);

describe.skipIf(!hasTestDatabase)('game services (integration)', () => {
  let handles: DbHandles;

  beforeAll(async () => {
    handles = await createTestDb();
  });

  afterAll(async () => {
    await handles.pool.end();
  });

  async function startedOnlineGame(services: ReturnType<typeof createGameServices>) {
    const host = await services.player('Host');
    const guest = await services.player('Guest');
    const created = await services.lobby.create(host, IP, { vsComputer: false });
    expect(created.snapshot.code).toMatch(/^[A-Z0-9]{6}$/u);
    await services.lobby.join(guest, { code: created.snapshot.code ?? '' });
    await services.play.placeFleet(host, created.snapshot.game.uid, fixedFleetV1());
    const started = await services.play.placeFleet(
      guest,
      created.snapshot.game.uid,
      fixedFleetV1(),
    );
    return { host, guest, gameUid: created.snapshot.game.uid, started };
  }

  it('plays an online game from room code to victory and keeps the history', async () => {
    const services = createGameServices(handles.db);
    const { host, guest, gameUid, started } = await startedOnlineGame(services);
    expect(started.game.status).toBe('playing');

    // everyone shoots only at ship cells, so the first player never misses and wins
    const shooter: Player = started.game.turn === 1 ? host : guest;
    let snapshot: GameSnapshot = started;
    for (const cell of FLEET_CELLS) snapshot = await services.play.shoot(shooter, gameUid, cell);

    expect(snapshot.game.status).toBe('finished');
    expect(snapshot.game.finishReason).toBe('all_sunk');
    expect(snapshot.game.winnerSeat).toBe(started.game.turn);
    expect(snapshot.code).toBeNull();

    const moves = await handles.db
      .selectFrom('moves')
      .select(({ fn }) => fn.countAll<string>().as('count'))
      .where('game_uid', '=', gameUid)
      .executeTakeFirstOrThrow();
    expect(Number(moves.count)).toBe(FLEET_CELLS.length);
    expect(await services.lobby.activeGames(host)).toEqual([]);
    expect(services.notifier.calls.at(-1)?.events.some((e) => e.type === 'gameFinished')).toBe(
      true,
    );
  });

  it('rejects shots out of turn and while the opponent is offline', async () => {
    const services = createGameServices(handles.db);
    const { host, guest, gameUid, started } = await startedOnlineGame(services);
    const [mover, waiter] = started.game.turn === 1 ? [host, guest] : [guest, host];

    await expect(services.play.shoot(waiter, gameUid, { x: 0, y: 0 })).rejects.toMatchObject({
      code: ErrorCode.NOT_YOUR_TURN,
    });
    services.presence.disconnected(waiter.uid);
    await expect(services.play.shoot(mover, gameUid, { x: 0, y: 0 })).rejects.toMatchObject({
      code: ErrorCode.OPPONENT_OFFLINE,
    });
  });

  it('tells outsiders whether a game is joinable, full, and lets a seat token take a seat over', async () => {
    const services = createGameServices(handles.db);
    const host = await services.player('Host');
    const created = await services.lobby.create(host, IP, { vsComputer: false });
    const gameUid = created.snapshot.game.uid;
    const outsider = await services.player('Outsider');

    expect((await services.lobby.open(outsider, gameUid)).kind).toBe('joinable');
    const guest = await services.player('Guest');
    const joined = await services.lobby.join(guest, { gameUid });
    expect(joined.seat).toBe(2);
    expect(joined.seatToken).not.toBeNull();
    // joining again is harmless and doesn't hand out a new secret
    expect((await services.lobby.join(guest, { gameUid })).seatToken).toBeNull();

    expect((await services.lobby.open(outsider, gameUid)).kind).toBe('full');
    await expect(services.lobby.join(outsider, { gameUid })).rejects.toMatchObject({
      code: ErrorCode.GAME_FULL,
    });

    // the host continues on another device (a new player identity) with the seat link
    const otherDevice = await services.player('Host');
    const takenOver = await services.lobby.open(otherDevice, gameUid, created.seatToken ?? '');
    expect(takenOver).toMatchObject({ kind: 'seated', seat: 1 });
    expect((await services.lobby.open(host, gameUid)).kind).toBe('full');
  });

  it('limits game creation per IP', async () => {
    const services = createGameServices(handles.db, { createLimit: 2 });
    const host = await services.player('Busy');
    const ip = '198.51.100.20';
    await services.lobby.create(host, ip, { vsComputer: false });
    await services.lobby.create(host, ip, { vsComputer: true, aiLevel: 'easy' });
    await expect(services.lobby.create(host, ip, { vsComputer: false })).rejects.toMatchObject({
      code: ErrorCode.RATE_LIMITED,
      details: { retryAfterSec: expect.any(Number) as number },
    });
    // another IP is not affected
    await services.lobby.create(host, '198.51.100.21', { vsComputer: false });
  });

  it('pairs two players with quick match', async () => {
    const services = createGameServices(handles.db);
    const first = await services.player('Quick1');
    const second = await services.player('Quick2');
    const waiting = await services.lobby.quickMatch(first, '192.0.2.1');
    expect(waiting.snapshot.game.status).toBe('waiting');
    const matched = await services.lobby.quickMatch(second, '192.0.2.2');
    expect(matched.snapshot.game.uid).toBe(waiting.snapshot.game.uid);
    expect(matched.snapshot.game.status).toBe('placement');
  });

  it('lets the computer play its turns until the game ends', async () => {
    const services = createGameServices(handles.db);
    const human = await services.player('Human');
    const created = await services.lobby.create(human, IP, { vsComputer: true, aiLevel: 'hard' });
    expect(created.snapshot.code).toBeNull();
    const gameUid = created.snapshot.game.uid;
    let snapshot = await services.play.placeFleet(human, gameUid, fixedFleetV1());
    expect(snapshot.game.status).toBe('playing');

    const skipped = new Set<string>();
    // the human shoots at the first unshot cell; the computer answers via its scheduled turns
    for (let step = 0; step < 500 && snapshot.game.status === 'playing'; step++) {
      if (snapshot.game.turn === 2) {
        // exactly one computer shot is pending; run it like the timer would
        const tasks = services.scheduled.splice(0);
        expect(tasks).toHaveLength(1);
        for (const task of tasks) await task();
        snapshot = openSnapshot(await services.lobby.open(human, gameUid));
        continue;
      }
      const shot = new Set(snapshot.game.seats[2].shotsReceived.map((s) => `${s.x},${s.y}`));
      const cell = allCells().find(
        ({ x, y }) => !shot.has(`${x},${y}`) && !skipped.has(`${x},${y}`),
      );
      if (!cell) break;
      try {
        snapshot = await services.play.shoot(human, gameUid, cell);
      } catch (error) {
        // cells auto-marked around sunk ships can't be shot; skip them
        expect(error).toMatchObject({ code: ErrorCode.CELL_ALREADY_SHOT });
        skipped.add(`${cell.x},${cell.y}`);
      }
    }
    expect(snapshot.game.status).toBe('finished');
    expect(snapshot.game.seats[1].shotsReceived.length).toBeGreaterThan(0);
  });

  it('housekeeping cancels rooms nobody joined for a day', async () => {
    const services = createGameServices(handles.db);
    const host = await services.player('Lonely');
    const created = await services.lobby.create(host, IP, { vsComputer: false });
    services.now.value += 25 * 60 * 60 * 1000;
    expect(await services.housekeeping.runOnce()).toBeGreaterThan(0);
    const opened = await services.lobby.open(host, created.snapshot.game.uid);
    expect(opened).toMatchObject({ kind: 'seated' });
    expect(opened.kind === 'seated' && opened.snapshot.game.status).toBe('cancelled');
  });
});

function allCells(): { x: number; y: number }[] {
  const cells: { x: number; y: number }[] = [];
  for (let y = 0; y < 10; y++) for (let x = 0; x < 10; x++) cells.push({ x, y });
  return cells;
}

function openSnapshot(
  result: Awaited<ReturnType<ReturnType<typeof createGameServices>['lobby']['open']>>,
) {
  if (result.kind !== 'seated') throw new Error('Expected a seat');
  return result.snapshot;
}
