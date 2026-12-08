import { describe, expect, it } from 'vitest';

import {
  createGameCore,
  placeFleet,
  resign,
  seatSecondPlayer,
  shoot,
} from '../../../src/game/game-engine.js';
import { toPlayerView } from '../../../src/game/player-view.js';
import { RULESET_V1 } from '../../../src/game/rules/v1.ruleset.js';
import { fixedFleetV1 } from '../../helpers/fleets.js';

function playing() {
  let core = seatSecondPlayer(createGameCore()).core;
  core = placeFleet(RULESET_V1, core, 1, fixedFleetV1(), () => 0).core;
  return placeFleet(RULESET_V1, core, 2, fixedFleetV1(), () => 0).core;
}

describe('toPlayerView', () => {
  it('never shows unsunk enemy ships during the game', () => {
    let core = playing();
    core = shoot(RULESET_V1, core, 1, { x: 3, y: 0 }).core; // hit, not sunk
    const view = toPlayerView(RULESET_V1, core, 1);
    expect(view.target.revealedShips).toBeNull();
    expect(view.target.sunkShips).toEqual([]);
    expect(view.target.shots).toEqual([{ x: 3, y: 0, seq: 1, result: 'hit' }]);
    expect(JSON.stringify(view.target)).not.toContain('"ships"');
    expect(view.own.ships).toHaveLength(10);
    expect(view.turn).toBe('you');
  });

  it('shows sunk ships and reveals the whole fleet when the game ends', () => {
    let core = playing();
    core = shoot(RULESET_V1, core, 1, { x: 0, y: 5 }).core; // sink a 1-cell ship
    expect(toPlayerView(RULESET_V1, core, 1).target.sunkShips).toHaveLength(1);
    core = resign(core, 2).core;
    const view = toPlayerView(RULESET_V1, core, 1);
    expect(view.target.revealedShips).toHaveLength(10);
    expect(view.winner).toBe('you');
  });

  it('is relative to the viewer', () => {
    const view = toPlayerView(RULESET_V1, playing(), 2);
    expect(view.turn).toBe('opponent');
    expect(view.seat).toBe(2);
  });
});
