import { describe, expect, it } from 'vitest';

import { createGameCore, seatSecondPlayer, timeout } from '../../../src/game/game-engine.js';
import type { Game } from '../../../src/models/game.model.js';
import { deadlinePolicy, timeoutLoser } from '../../../src/services/game-clock.service.js';

const NOW = new Date('2026-12-08T12:00:00Z');
const policy = deadlinePolicy({ placementSec: 120, turnSec: 60 });

function game(overrides: Partial<Game> = {}): Game {
  return {
    ...seatSecondPlayer(createGameCore()).core,
    uid: 'g',
    rulesVersion: 1,
    isPublic: false,
    aiLevel: null,
    rated: true,
    deadlineAt: null,
    updatedAt: NOW,
    finishedAt: null,
    ...overrides,
  };
}
const at = (sec: number) => new Date(NOW.getTime() + sec * 1000);

describe('deadlinePolicy', () => {
  it('gives unrated games no clock', () => {
    expect(policy(game({ rated: false }), game({ rated: false }), NOW)).toBeNull();
  });

  it('keeps one placement deadline for both players', () => {
    const placing = game({ deadlineAt: at(30) });
    expect(policy(placing, placing, NOW)).toEqual(at(30));
  });

  it('starts and resets a turn clock on every shot, and keeps it otherwise', () => {
    const placing = game({ deadlineAt: at(30) });
    const playing = game({ status: 'playing', turn: 1, moveCount: 0, deadlineAt: at(30) });
    expect(policy(placing, playing, NOW)).toEqual(at(60));
    expect(policy(playing, { ...playing, moveCount: 1 }, NOW)).toEqual(at(60));
    expect(policy(playing, playing, NOW)).toEqual(at(30));
  });

  it('stops the clock when the game ends', () => {
    expect(policy(game(), game({ status: 'finished' }), NOW)).toBeNull();
  });
});

describe('timeout', () => {
  it('in placement the only unready seat loses; nobody ready cancels', () => {
    const oneReady = game();
    oneReady.seats[1].ready = true;
    expect(timeoutLoser(oneReady)).toBe(2);
    expect(timeoutLoser(game())).toBeNull();
    const cancelled = timeout(game(), null).core;
    expect(cancelled).toMatchObject({
      status: 'cancelled',
      winnerSeat: null,
      finishReason: 'timeout',
    });
  });

  it('in battle the player to move loses', () => {
    const playing = game({ status: 'playing', turn: 2 });
    expect(timeoutLoser(playing)).toBe(2);
    expect(timeout(playing, 2).core).toMatchObject({
      status: 'finished',
      winnerSeat: 1,
      finishReason: 'timeout',
    });
  });
});
