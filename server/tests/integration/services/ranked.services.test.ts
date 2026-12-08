import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import type { DbHandles } from '../../../src/db/pool.js';
import { ErrorCode } from '../../../src/errors/error-codes.js';
import type { Player } from '../../../src/models/player.model.js';
import { GameRepresenter } from '../../../src/representers/game.representer.js';
import { fixedFleetV1 } from '../../helpers/fleets.js';
import {
  createGameServices,
  TEST_PLACEMENT_SEC,
  TEST_TURN_SEC,
} from '../../helpers/game-services.js';
import { createTestDb, hasTestDatabase } from '../../helpers/test-db.js';

describe.skipIf(!hasTestDatabase)('ranked queue and clock (integration)', () => {
  let handles: DbHandles;

  beforeAll(async () => {
    handles = await createTestDb();
  });

  beforeEach(async () => {
    // tests share one database: start every test with an empty queue
    await handles.db.deleteFrom('ranked_queue').execute();
  });

  afterAll(async () => {
    await handles.pool.end();
  });

  type Services = ReturnType<typeof createGameServices>;

  async function accountRated(services: Services, nickname: string, rating: number) {
    const player = await services.account(nickname);
    await handles.db
      .updateTable('player_ratings')
      .set({ rating })
      .where('player_uid', '=', player.uid)
      .execute();
    return player;
  }

  async function matched(services: Services) {
    const a = await services.account('Ann');
    const b = await services.account('Bob');
    await services.matchmaking.join(a);
    await services.matchmaking.join(b);
    const gameUid = services.rankedNotifier.matches[0]?.gameUid ?? '';
    return { a, b, gameUid };
  }

  const advance = (services: Services, sec: number) => {
    services.now.value += sec * 1000;
  };

  it('refuses guests', async () => {
    const services = createGameServices(handles.db);
    const guest = await services.player('Guest');
    await expect(services.matchmaking.join(guest)).rejects.toMatchObject({
      code: ErrorCode.ACCOUNT_REQUIRED,
    });
  });

  it('pairs close ratings at once into a rated game in placement with a clock', async () => {
    const services = createGameServices(handles.db);
    const a = await accountRated(services, 'Ann', 1000);
    const b = await accountRated(services, 'Bob', 1050);
    expect(await services.matchmaking.join(a)).toEqual({ waitingSec: 0, window: 100 });
    await services.matchmaking.join(b);

    const matches = services.rankedNotifier.matches;
    expect(matches.map((m) => m.playerUid).sort()).toEqual([a.uid, b.uid].sort());
    const gameUid = matches[0]?.gameUid ?? '';
    expect(matches[1]?.gameUid).toBe(gameUid);

    const snapshot = await services.store.snapshot(handles.db, gameUid);
    expect(snapshot.game).toMatchObject({ status: 'placement', rated: true, isPublic: false });
    expect(snapshot.seats).toHaveLength(2);
    expect(snapshot.clock?.msLeft).toBe(TEST_PLACEMENT_SEC * 1000);
    const view = GameRepresenter.forViewer(snapshot, 1, true).game;
    expect(view.clock).toEqual({ msLeft: TEST_PLACEMENT_SEC * 1000 });
    expect(view.code).toBeNull();
    expect(await handles.db.selectFrom('ranked_queue').selectAll().execute()).toEqual([]);
  });

  it('pairs far ratings only after the window widens, and never alone', async () => {
    const services = createGameServices(handles.db);
    const a = await accountRated(services, 'Ann', 1000);
    const b = await accountRated(services, 'Bob', 1600);
    await services.matchmaking.join(a);
    await services.matchmaking.join(a); // joining twice keeps one place
    await services.matchmaking.join(b);
    expect(services.rankedNotifier.matches).toEqual([]);

    await services.matchmaking.sweep();
    expect(services.rankedNotifier.statuses.map((s) => s.playerUid).sort()).toEqual(
      [a.uid, b.uid].sort(),
    );

    advance(services, 61);
    await services.matchmaking.sweep();
    expect(services.rankedNotifier.matches).toHaveLength(2);
  });

  it('leaving the queue stops the search', async () => {
    const services = createGameServices(handles.db);
    const a = await services.account('Ann');
    await services.matchmaking.join(a);
    expect(await services.matchmaking.leave(a.uid)).toBe(true);
    expect(await services.matchmaking.leave(a.uid)).toBe(false);
  });

  it('a player who did not place in time loses, and the rating counts', async () => {
    const services = createGameServices(handles.db);
    const { a, b, gameUid } = await matched(services);
    await services.play.placeFleet(a, gameUid, fixedFleetV1());

    // (the sweep also sees other tests' games, so check this game's state, not counts)
    advance(services, TEST_PLACEMENT_SEC - 1);
    await services.gameClock.sweep();
    expect((await services.store.snapshot(handles.db, gameUid)).game.status).toBe('placement');
    advance(services, 2);
    await services.gameClock.sweep();

    const snapshot = await services.store.snapshot(handles.db, gameUid);
    const seatOfA = snapshot.seats.find((s) => s.player.uid === a.uid)?.seat;
    expect(snapshot.game).toMatchObject({ status: 'finished', finishReason: 'timeout' });
    expect(snapshot.game.winnerSeat).toBe(seatOfA);
    expect(snapshot.clock).toBeNull();
    expect((await services.ratings.find(a.uid))?.rating).toBe(1020);
    expect((await services.ratings.find(b.uid))?.rating).toBe(980);
  });

  it('nobody placing in time cancels the game without a rating change', async () => {
    const services = createGameServices(handles.db);
    const { a, gameUid } = await matched(services);
    advance(services, TEST_PLACEMENT_SEC + 1);
    await services.gameClock.sweep();
    const snapshot = await services.store.snapshot(handles.db, gameUid);
    expect(snapshot.game).toMatchObject({ status: 'cancelled', finishReason: 'timeout' });
    expect((await services.ratings.find(a.uid))?.games).toBe(0);
  });

  it('in battle each shot resets the clock, the mover loses on time, and offline is no excuse', async () => {
    const services = createGameServices(handles.db);
    const { a, b, gameUid } = await matched(services);
    await services.play.placeFleet(a, gameUid, fixedFleetV1());
    const started = await services.play.placeFleet(b, gameUid, fixedFleetV1());
    expect(started.clock?.msLeft).toBe(TEST_TURN_SEC * 1000);
    const seatOf = (p: Player) => started.seats.find((s) => s.player.uid === p.uid)?.seat;
    const [mover, waiter] = started.game.turn === seatOf(a) ? [a, b] : [b, a];

    // the opponent being offline doesn't stop a rated game
    services.presence.disconnected(waiter.uid);
    advance(services, TEST_TURN_SEC - 5);
    const cell = fixedFleetV1()[0]?.cells[0] ?? { x: 0, y: 0 };
    const hit = await services.play.shoot(mover, gameUid, cell);
    expect(hit.clock?.msLeft).toBe(TEST_TURN_SEC * 1000); // a hit keeps the turn with a fresh clock

    advance(services, TEST_TURN_SEC + 1);
    await services.gameClock.sweep();
    const snapshot = await services.store.snapshot(handles.db, gameUid);
    expect(snapshot.game).toMatchObject({ status: 'finished', finishReason: 'timeout' });
    expect(snapshot.game.winnerSeat).toBe(seatOf(waiter));
  });
});
