import { describe, expect, it } from 'vitest';

import {
  cancel,
  createGameCore,
  placeFleet,
  resign,
  seatSecondPlayer,
  shoot,
} from '../../../src/game/game-engine.js';
import { RULESET_V1 } from '../../../src/game/rules/v1.ruleset.js';
import type { GameCore } from '../../../src/models/game.model.js';
import { fixedFleetV1 } from '../../helpers/fleets.js';

const seat1First = () => 0; // pick() takes index 0 → seat 1 starts

function battleReady(): GameCore {
  let core = seatSecondPlayer(createGameCore()).core;
  core = placeFleet(RULESET_V1, core, 1, fixedFleetV1(), seat1First).core;
  return placeFleet(RULESET_V1, core, 2, fixedFleetV1(), seat1First).core;
}

describe('game engine', () => {
  it('goes waiting → placement → playing when both fleets are placed', () => {
    const waiting = createGameCore();
    expect(waiting.status).toBe('waiting');
    const placement = seatSecondPlayer(waiting).core;
    expect(placement.status).toBe('placement');
    const oneReady = placeFleet(RULESET_V1, placement, 1, fixedFleetV1(), seat1First);
    expect(oneReady.core.status).toBe('placement');
    expect(oneReady.events).toEqual([{ type: 'seatReady', seat: 1 }]);
    const both = placeFleet(RULESET_V1, oneReady.core, 2, fixedFleetV1(), seat1First);
    expect(both.core.status).toBe('playing');
    expect(both.core.turn).toBe(1);
  });

  it('does not mutate its input', () => {
    const core = battleReady();
    const before = structuredClone(core);
    shoot(RULESET_V1, core, 1, { x: 9, y: 0 });
    expect(core).toEqual(before);
  });

  it('a miss passes the turn, a hit keeps it', () => {
    let core = battleReady();
    core = shoot(RULESET_V1, core, 1, { x: 0, y: 0 }).core; // hit the L4
    expect(core.turn).toBe(1);
    core = shoot(RULESET_V1, core, 1, { x: 9, y: 0 }).core; // miss
    expect(core.turn).toBe(2);
    expect(core.moveCount).toBe(2);
  });

  it('rejects shots out of turn, outside the board and on already shot cells', () => {
    const core = shoot(RULESET_V1, battleReady(), 1, { x: 0, y: 0 }).core;
    expect(() => shoot(RULESET_V1, core, 2, { x: 1, y: 1 })).toThrow(
      expect.objectContaining({ code: 'NOT_YOUR_TURN' }),
    );
    expect(() => shoot(RULESET_V1, core, 1, { x: 10, y: 0 })).toThrow(
      expect.objectContaining({ code: 'VALIDATION_FAILED' }),
    );
    expect(() => shoot(RULESET_V1, core, 1, { x: 0, y: 0 })).toThrow(
      expect.objectContaining({ code: 'CELL_ALREADY_SHOT' }),
    );
  });

  it('sinking an L-shaped ship marks its whole outline and blocks those cells', () => {
    let core = battleReady();
    core = shoot(RULESET_V1, core, 1, { x: 0, y: 0 }).core;
    core = shoot(RULESET_V1, core, 1, { x: 0, y: 1 }).core;
    core = shoot(RULESET_V1, core, 1, { x: 0, y: 2 }).core;
    const { core: after, events } = shoot(RULESET_V1, core, 1, { x: 1, y: 2 });
    const shot = events[0];
    expect(shot).toMatchObject({ type: 'shot', result: 'sunk', nextTurn: 1 });
    if (shot?.type !== 'shot') throw new Error('expected shot event');
    expect(shot.sunkShip?.shape).toBe('L4');
    // outline of L4 at (0,0)(0,1)(0,2)(1,2), 8-neighbourhood, inside the board
    expect(shot.autoMarked.map((c) => `${c.x},${c.y}`).sort()).toEqual(
      ['1,0', '1,1', '2,1', '2,2', '2,3', '1,3', '0,3'].sort(),
    );
    expect(() => shoot(RULESET_V1, after, 1, { x: 1, y: 1 })).toThrow(
      expect.objectContaining({ code: 'CELL_ALREADY_SHOT' }),
    );
  });

  it('sinking the last ship finishes the game', () => {
    let core = battleReady();
    const allCells = fixedFleetV1().flatMap((ship) => ship.cells);
    for (const cell of allCells) core = shoot(RULESET_V1, core, 1, cell).core;
    expect(core.status).toBe('finished');
    expect(core.winnerSeat).toBe(1);
    expect(core.finishReason).toBe('all_sunk');
    expect(core.turn).toBeNull();
    expect(() => shoot(RULESET_V1, core, 1, { x: 9, y: 0 })).toThrow(
      expect.objectContaining({ code: 'GAME_WRONG_PHASE' }),
    );
  });

  it('resign makes the opponent win; cancel only works while waiting', () => {
    const resigned = resign(battleReady(), 1).core;
    expect(resigned).toMatchObject({ status: 'finished', winnerSeat: 2, finishReason: 'resigned' });
    expect(cancel(createGameCore()).core).toMatchObject({
      status: 'cancelled',
      finishReason: 'cancelled',
    });
    expect(() => cancel(battleReady())).toThrow(
      expect.objectContaining({ code: 'GAME_WRONG_PHASE' }),
    );
  });

  it('refuses a second placement for the same seat', () => {
    const core = placeFleet(
      RULESET_V1,
      seatSecondPlayer(createGameCore()).core,
      1,
      fixedFleetV1(),
      seat1First,
    ).core;
    expect(() => placeFleet(RULESET_V1, core, 1, fixedFleetV1(), seat1First)).toThrow(
      expect.objectContaining({ code: 'GAME_WRONG_PHASE' }),
    );
  });
});
