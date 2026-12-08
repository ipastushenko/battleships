import { describe, expect, it } from 'vitest';

import {
  createGameCore,
  placeFleet,
  seatSecondPlayer,
  shoot,
} from '../../../src/game/game-engine.js';
import { RULESET_V1 } from '../../../src/game/rules/v1.ruleset.js';
import type { Game } from '../../../src/models/game.model.js';
import {
  GameRepresenter,
  type GameViewSource,
} from '../../../src/representers/game.representer.js';
import { fixedFleetV1 } from '../../helpers/fleets.js';

const HOST = {
  uid: '0190a000-0000-7000-8000-000000000001',
  nickname: 'Anna',
  kind: 'guest' as const,
};
const GUEST = {
  uid: '0190a000-0000-7000-8000-000000000002',
  nickname: 'Boris',
  kind: 'guest' as const,
};

function source(): GameViewSource {
  let core = seatSecondPlayer(createGameCore()).core;
  core = placeFleet(RULESET_V1, core, 1, fixedFleetV1(), () => 0).core;
  core = placeFleet(RULESET_V1, core, 2, fixedFleetV1(), () => 0).core;
  const shooter = core.turn ?? 1;
  core = shoot(RULESET_V1, core, shooter, { x: 3, y: 0 }).core; // hit, not sunk
  core = shoot(RULESET_V1, core, shooter, { x: 0, y: 5 }).core; // sinks a 1-cell ship
  const game: Game = {
    ...core,
    uid: '0190a000-0000-7000-8000-0000000000aa',
    rulesVersion: 1,
    isPublic: true,
    aiLevel: null,
    rated: false,
    deadlineAt: null,
    updatedAt: new Date(),
    finishedAt: null,
  };
  return {
    game,
    ruleset: RULESET_V1,
    code: 'ABC234',
    seats: [
      { seat: 1, player: HOST },
      { seat: 2, player: GUEST },
    ],
  };
}

describe('GameRepresenter.forViewer', () => {
  it('shows the opponent only shots, sunk ships and names — never hidden ships or internals', () => {
    const src = source();
    const viewer = src.game.turn ?? 1;
    const { game } = GameRepresenter.forViewer(src, viewer, true);

    expect(Object.keys(game).sort()).toEqual(
      [
        'aiLevel',
        'clock',
        'code',
        'finishReason',
        'gameUid',
        'moveCount',
        'moves',
        'opponent',
        'rated',
        'ratingChange',
        'rules',
        'status',
        'turn',
        'vsComputer',
        'winner',
        'you',
      ].sort(),
    );
    expect(Object.keys(game.opponent).sort()).toEqual(
      [
        'autoMarked',
        'isComputer',
        'nickname',
        'online',
        'rating',
        'ready',
        'revealedShips',
        'shots',
        'sunkShips',
      ].sort(),
    );
    expect(game.opponent.revealedShips).toBeNull();
    expect(game.opponent.sunkShips).toHaveLength(1);
    expect(game.opponent.sunkShips[0]?.cells).toEqual([{ x: 0, y: 5 }]);
    expect(game.you.ships).toHaveLength(10);
    // the code is hidden once the game started; internals never appear
    expect(game.code).toBeNull();
    const json = JSON.stringify(game);
    // (rules.version is public: it's the rules version, not the row's lock version)
    for (const secret of ['isPublic', 'updatedAt', 'uid"', HOST.uid, GUEST.uid, 'seatHash']) {
      expect(json).not.toContain(secret);
    }
  });

  it('writes the move log from the viewer side with coordinates', () => {
    const src = source();
    const shooter = src.game.turn ?? 1;
    const asShooter = GameRepresenter.forViewer(src, shooter, true).game;
    expect(asShooter.moves).toEqual([
      { seq: 1, x: 3, y: 0, result: 'hit', by: 'you', coord: 'D1' },
      { seq: 2, x: 0, y: 5, result: 'sunk', by: 'you', coord: 'A6' },
    ]);
    const other = shooter === 1 ? 2 : 1;
    const asOther = GameRepresenter.forViewer(src, other, false).game;
    expect(asOther.moves.map((m) => m.by)).toEqual(['opponent', 'opponent']);
    expect(asOther.opponent.online).toBe(false);
    expect(asOther.opponent.nickname).toBe(shooter === 1 ? 'Anna' : 'Boris');
  });
});

describe('GameRepresenter ratings', () => {
  const ratings = {
    1: { rating: 1016, change: { before: 1000, after: 1016 } },
    2: { rating: 984, change: { before: 1000, after: 984 } },
  };

  it('shows ratings and the change from the viewer side in rated games', () => {
    const src = source();
    const rated = { ...src, game: { ...src.game, rated: true }, ratings };
    const { game } = GameRepresenter.forViewer(rated, 2, true);
    expect(game.rated).toBe(true);
    expect(game.you.rating).toBe(984);
    expect(game.opponent.rating).toBe(1016);
    expect(game.ratingChange).toEqual({
      you: { before: 1000, after: 984 },
      opponent: { before: 1000, after: 1016 },
    });
  });

  it('never shows ratings for unrated games', () => {
    const { game } = GameRepresenter.forViewer({ ...source(), ratings }, 1, true);
    expect(game.rated).toBe(false);
    expect(game.you.rating).toBeNull();
    expect(game.opponent.rating).toBeNull();
    expect(game.ratingChange).toBeNull();
  });
});
