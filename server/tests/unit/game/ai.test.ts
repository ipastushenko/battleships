import { describe, expect, it } from 'vitest';

import { getStrategy } from '../../../src/game/ai/index.js';
import { randomFleet } from '../../../src/game/board.js';
import {
  createGameCore,
  placeFleet,
  seatSecondPlayer,
  shoot,
} from '../../../src/game/game-engine.js';
import { targetBoardView } from '../../../src/game/player-view.js';
import { seededRandom } from '../../../src/game/random.js';
import { RULESET_V1 } from '../../../src/game/rules/v1.ruleset.js';
import type { AiLevel, GameCore } from '../../../src/models/game.model.js';

const GAMES = 60;

/** Seat 1 (the AI) shoots at a random fleet until everything is sunk. Returns the shot count. */
function simulate(level: AiLevel, seed: number): number {
  const random = seededRandom(seed);
  let core: GameCore = seatSecondPlayer(createGameCore()).core;
  core = placeFleet(RULESET_V1, core, 1, randomFleet(RULESET_V1, random), () => 0).core;
  core = placeFleet(RULESET_V1, core, 2, randomFleet(RULESET_V1, random), () => 0).core;
  const strategy = getStrategy(level);
  let shots = 0;
  while (core.status === 'playing') {
    const target = targetBoardView(RULESET_V1, core, 1);
    // shoot() throws on repeated or blocked cells, so an illegal choice fails the test
    core = shoot(RULESET_V1, core, 1, strategy.chooseShot(RULESET_V1, target, random)).core;
    if (core.turn === 2) core = { ...core, turn: 1 }; // single-shooter simulation
    shots++;
    if (shots > 100) throw new Error('AI exceeded 100 shots');
  }
  return shots;
}

function averageShots(level: AiLevel): number {
  let total = 0;
  for (let seed = 1; seed <= GAMES; seed++) total += simulate(level, seed);
  return total / GAMES;
}

describe('computer opponent', () => {
  it('every level finishes every game with legal shots only', () => {
    for (const level of ['easy', 'normal', 'hard'] as const) {
      for (let seed = 1; seed <= 10; seed++) expect(simulate(level, seed)).toBeLessThanOrEqual(100);
    }
  });

  it('is clearly stronger on higher levels', () => {
    const easy = averageShots('easy');
    const normal = averageShots('normal');
    const hard = averageShots('hard');
    expect(normal).toBeLessThan(easy - 10);
    expect(hard).toBeLessThan(normal - 3);
  });
});
