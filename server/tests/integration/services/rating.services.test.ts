import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { DbHandles } from '../../../src/db/pool.js';
import type { Player } from '../../../src/models/player.model.js';
import { GameRepresenter } from '../../../src/representers/game.representer.js';
import type { GameSnapshot } from '../../../src/services/game-notifier.js';
import { fixedFleetV1 } from '../../helpers/fleets.js';
import { createGameServices } from '../../helpers/game-services.js';
import { createTestDb, hasTestDatabase } from '../../helpers/test-db.js';

const IP = '203.0.113.8';
const FLEET_CELLS = fixedFleetV1().flatMap((ship) => ship.cells);

describe.skipIf(!hasTestDatabase)('rating (integration)', () => {
  let handles: DbHandles;

  beforeAll(async () => {
    handles = await createTestDb();
  });

  afterAll(async () => {
    await handles.pool.end();
  });

  type Services = ReturnType<typeof createGameServices>;

  /** Two accounts in a started game; `rated` marks it ranked (as the ranked queue will). */
  async function startedGame(services: Services, rated: boolean) {
    const host = await services.account('Host');
    const guest = await services.account('Guest');
    const created = await services.lobby.create(host, IP, { vsComputer: false });
    const gameUid = created.snapshot.game.uid;
    await services.lobby.join(guest, { gameUid });
    if (rated) {
      await handles.db
        .updateTable('games')
        .set({ rated: true })
        .where('uid', '=', gameUid)
        .execute();
    }
    await services.play.placeFleet(host, gameUid, fixedFleetV1());
    const started = await services.play.placeFleet(guest, gameUid, fixedFleetV1());
    const [mover, waiter] = started.game.turn === 1 ? [host, guest] : [guest, host];
    return { gameUid, mover, waiter, started };
  }

  async function sinkAll(services: Services, shooter: Player, gameUid: string) {
    let snapshot: GameSnapshot | null = null;
    for (const cell of FLEET_CELLS) snapshot = await services.play.shoot(shooter, gameUid, cell);
    if (!snapshot) throw new Error('no shots');
    return snapshot;
  }

  it('applies Elo when a rated game is won and shows the change to both players', async () => {
    const services = createGameServices(handles.db);
    const { gameUid, mover, waiter, started } = await startedGame(services, true);
    expect(started.ratings?.[1]).toEqual({ rating: 1000, change: null });

    const finished = await sinkAll(services, mover, gameUid);
    expect(await services.ratings.find(mover.uid)).toMatchObject({
      rating: 1020,
      games: 1,
      wins: 1,
    });
    expect(await services.ratings.find(waiter.uid)).toMatchObject({
      rating: 980,
      games: 1,
      wins: 0,
    });

    const winnerSeat = finished.game.winnerSeat ?? 1;
    const view = GameRepresenter.forViewer(finished, winnerSeat, true).game;
    expect(view.rated).toBe(true);
    expect(view.you.rating).toBe(1020);
    expect(view.opponent.rating).toBe(980);
    expect(view.ratingChange).toEqual({
      you: { before: 1000, after: 1020 },
      opponent: { before: 1000, after: 980 },
    });
  });

  it('counts a resignation as a loss', async () => {
    const services = createGameServices(handles.db);
    const { gameUid, mover, waiter } = await startedGame(services, true);
    await services.play.resign(mover, gameUid);
    expect((await services.ratings.find(mover.uid))?.rating).toBe(980);
    expect((await services.ratings.find(waiter.uid))?.rating).toBe(1020);
  });

  it('cannot apply the same game twice', async () => {
    const services = createGameServices(handles.db);
    const { gameUid, mover, waiter } = await startedGame(services, true);
    const finished = await sinkAll(services, mover, gameUid);

    await services.ratingService.applyResult(handles.db, finished.game, finished.seats);
    expect((await services.ratings.find(mover.uid))?.rating).toBe(1020);
    expect((await services.ratings.find(waiter.uid))?.games).toBe(1);
  });

  it('leaves ratings alone in unrated games', async () => {
    const services = createGameServices(handles.db);
    const { gameUid, mover, waiter, started } = await startedGame(services, false);
    expect(started.ratings).toBeNull();
    const finished = await sinkAll(services, mover, gameUid);

    expect((await services.ratings.find(mover.uid))?.games).toBe(0);
    expect((await services.ratings.find(waiter.uid))?.rating).toBe(1000);
    const view = GameRepresenter.forViewer(finished, 1, true).game;
    expect(view.rated).toBe(false);
    expect(view.you.rating).toBeNull();
    expect(view.ratingChange).toBeNull();
  });
});
