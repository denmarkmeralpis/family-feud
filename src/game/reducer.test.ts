import { afterEach, describe, expect, it, vi } from 'vitest';
import { MAX_TEAM_NAME } from './config';
import { gameReducer } from './reducer';
import type { Action, FastMoneyState, GameConfig, GameState, Question, Round } from './types';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function question(id: string, points: number[]): Question {
  return {
    id,
    prompt: `Prompt ${id}`,
    answers: points.map((p, i) => ({ text: `${id}-${i + 1}`, points: p })),
  };
}

const Q_A = question('a', [40, 30, 20, 10]);
const Q_B = question('b', [50, 30, 20]);
const Q_C = question('c', [35, 25, 20, 10, 5]);
const Q_D = question('d', [45, 25, 15, 10]);
const Q_E = question('e', [30, 20, 15, 12, 10, 8]);
const FM_QUESTIONS = [
  question('fm1', [60, 20, 10, 5, 3]),
  question('fm2', [45, 25, 15, 10, 5]),
  question('fm3', [38, 22, 18, 12, 6]),
  question('fm4', [50, 30, 10, 6, 4]),
  question('fm5', [33, 27, 20, 12, 8]),
];

function config(patch: Partial<GameConfig> = {}): GameConfig {
  return {
    teamNames: ['Alpha', 'Bravo'],
    mode: 'rounds',
    multipliers: [1, 1, 2, 3],
    targetScore: 300,
    fastMoney: true,
    fastMoneyTarget: 200,
    fastMoneySeconds: [20, 25],
    packId: 'fixture',
    packName: 'Fixture',
    ...patch,
  };
}

function titleState(patch: Partial<GameState> = {}): GameState {
  return {
    version: 1,
    config: config(),
    teams: [
      { name: 'Alpha', score: 0 },
      { name: 'Bravo', score: 0 },
    ],
    screen: 'title',
    round: null,
    roundsPlayed: 0,
    pool: [Q_A, Q_B, Q_C, Q_D, Q_E],
    fastMoneyQuestions: FM_QUESTIONS,
    fastMoney: null,
    soundOn: true,
    fx: { id: 0, cues: [] },
    ...patch,
  };
}

/** A round on Q_A (40/30/20/10), round 1 at ×1 in face-off unless patched. */
function inRound(patch: Partial<Round> = {}, statePatch: Partial<GameState> = {}): GameState {
  return titleState({
    screen: 'round',
    roundsPlayed: 1,
    pool: [Q_B, Q_C, Q_D, Q_E],
    fx: { id: 10, cues: ['roundStart'] },
    round: {
      number: 1,
      multiplier: 1,
      question: Q_A,
      revealed: [false, false, false, false],
      questionVisible: false,
      strikes: 0,
      bank: 0,
      control: null,
      phase: 'faceoff',
      winner: null,
      awarded: 0,
      ...patch,
    },
    ...statePatch,
  });
}

const DONE: Partial<Round> = {
  phase: 'done',
  control: 0,
  winner: 0,
  bank: 40,
  awarded: 40,
  revealed: [true, false, false, false],
};

function gameOverState(statePatch: Partial<GameState> = {}): GameState {
  return inRound(
    { ...DONE, number: 4, multiplier: 3 },
    { screen: 'gameOver', roundsPlayed: 4, pool: [Q_C, Q_D], teams: [{ name: 'Alpha', score: 180 }, { name: 'Bravo', score: 120 }], ...statePatch },
  );
}

function fmState(statePatch: Partial<GameState> = {}): GameState {
  return reduce(gameOverState(statePatch), { type: 'FM_START', team: 1 });
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

/** Applies actions in order, freezing every input so any mutation throws. */
function reduce(state: GameState, ...actions: Action[]): GameState {
  return actions.reduce((s, a) => gameReducer(deepFreeze(s), a), state);
}

function roundOf(state: GameState): Round {
  if (!state.round) throw new Error('expected a round');
  return state.round;
}

function fmOf(state: GameState): FastMoneyState {
  if (!state.fastMoney) throw new Error('expected fast money');
  return state.fastMoney;
}

const START: Action = { type: 'START_ROUND' };
const STRIKE: Action = { type: 'STRIKE' };
const reveal = (index: number): Action => ({ type: 'REVEAL', index });
const control = (team: 0 | 1): Action => ({ type: 'SET_CONTROL', team });

// ---------------------------------------------------------------------------
// Main game actions
// ---------------------------------------------------------------------------

describe('START_ROUND', () => {
  it('starts round 1 from the title screen', () => {
    const state = titleState();
    const next = reduce(state, START);
    expect(next.screen).toBe('round');
    expect(next.roundsPlayed).toBe(1);
    expect(next.pool).toEqual([Q_B, Q_C, Q_D, Q_E]);
    expect(next.round).toEqual({
      number: 1,
      multiplier: 1,
      question: Q_A,
      revealed: [false, false, false, false],
      questionVisible: false,
      strikes: 0,
      bank: 0,
      control: null,
      phase: 'faceoff',
      winner: null,
      awarded: 0,
    });
    expect(next.fx).toEqual({ id: 1, cues: ['roundStart'] });
  });

  it('starts the next round with its multiplier once the current one is done', () => {
    const state = inRound({ ...DONE, number: 2 }, { roundsPlayed: 2 });
    const next = reduce(state, START);
    expect(roundOf(next)).toMatchObject({ number: 3, multiplier: 2, question: Q_B, phase: 'faceoff', winner: null });
    expect(next.roundsPlayed).toBe(3);
    expect(next.pool).toEqual([Q_C, Q_D, Q_E]);
    expect(next.teams).toBe(state.teams);
    expect(next.fx).toEqual({ id: 11, cues: ['roundStart'] });
  });

  it.each<[string, GameState]>([
    ['face-off in progress', inRound()],
    ['play in progress', inRound({ phase: 'play', control: 0 })],
    ['steal in progress', inRound({ phase: 'steal', control: 0, strikes: 3 })],
    ['empty pool', titleState({ pool: [] })],
    ['game over', gameOverState()],
    ['fast money', fmState()],
  ])('is a no-op with %s', (_, state) => {
    expect(reduce(state, START)).toBe(state);
  });

  it("is a no-op once the game is decided in 'rounds' mode", () => {
    const last = inRound({ ...DONE, number: 4 }, { roundsPlayed: 4 });
    expect(reduce(last, START)).toBe(last);
    const notYet = inRound({ ...DONE, number: 3 }, { roundsPlayed: 3 });
    expect(roundOf(reduce(notYet, START)).number).toBe(4);
  });

  it("is a no-op once the game is decided in 'target' mode", () => {
    const target = config({ mode: 'target', targetScore: 300 });
    const reached = inRound(DONE, { config: target, teams: [{ name: 'Alpha', score: 300 }, { name: 'Bravo', score: 10 }] });
    expect(reduce(reached, START)).toBe(reached);
    const short = inRound(DONE, { config: target, teams: [{ name: 'Alpha', score: 299 }, { name: 'Bravo', score: 10 }] });
    expect(reduce(short, START).screen).toBe('round');
    expect(roundOf(reduce(short, START)).number).toBe(2);
  });

  it("clamps the multiplier to the last one in 'target' mode", () => {
    const state = inRound({ ...DONE, number: 7 }, { roundsPlayed: 7, config: config({ mode: 'target' }) });
    expect(roundOf(reduce(state, START))).toMatchObject({ number: 8, multiplier: 3 });
  });
});

describe('EXTRA_ROUND', () => {
  it("appends the last multiplier in 'rounds' mode and starts a round despite the game being decided", () => {
    const state = gameOverState();
    const next = reduce(state, { type: 'EXTRA_ROUND' });
    expect(next.config.multipliers).toEqual([1, 1, 2, 3, 3]);
    expect(state.config.multipliers).toEqual([1, 1, 2, 3]);
    expect(next.screen).toBe('round');
    expect(next.roundsPlayed).toBe(5);
    expect(roundOf(next)).toMatchObject({ number: 5, multiplier: 3, question: Q_C, phase: 'faceoff', bank: 0 });
    expect(next.pool).toEqual([Q_D]);
    expect(next.fx).toEqual({ id: 11, cues: ['roundStart'] });
  });

  it('drops unplayed rounds when the game was ended early, so the extra round is the last', () => {
    const state = gameOverState({ roundsPlayed: 2 });
    const next = reduce(state, { type: 'EXTRA_ROUND' });
    expect(next.config.multipliers).toEqual([1, 1, 3]);
    expect(roundOf(next)).toMatchObject({ number: 3, multiplier: 3 });
  });

  it("keeps the multipliers in 'target' mode", () => {
    const state = gameOverState({ config: config({ mode: 'target', multipliers: [1, 2] }) });
    const next = reduce(state, { type: 'EXTRA_ROUND' });
    expect(next.config).toBe(state.config);
    expect(roundOf(next)).toMatchObject({ number: 5, multiplier: 2, question: Q_C });
  });

  it.each<[string, GameState]>([
    ['title', titleState()],
    ['round', inRound(DONE)],
    ['fast money', fmState()],
    ['game over with an empty pool', gameOverState({ pool: [] })],
  ])('is a no-op on %s', (_, state) => {
    expect(reduce(state, { type: 'EXTRA_ROUND' })).toBe(state);
  });
});

describe('SWAP_QUESTION', () => {
  it('replaces the question with pool[0] and resets the face-off', () => {
    const state = inRound({ questionVisible: true });
    const next = reduce(state, { type: 'SWAP_QUESTION' });
    expect(next.round).toEqual({
      ...roundOf(state),
      question: Q_B,
      revealed: [false, false, false],
      questionVisible: false,
      bank: 0,
    });
    expect(next.pool).toEqual([Q_C, Q_D, Q_E]);
    expect(next.fx).toBe(state.fx);
  });

  it('consumes the pool on repeated swaps and stops when it is empty', () => {
    let state = inRound({}, { pool: [Q_B, Q_C] });
    state = reduce(state, { type: 'SWAP_QUESTION' }, { type: 'SWAP_QUESTION' });
    expect(roundOf(state).question).toBe(Q_C);
    expect(state.pool).toEqual([]);
    expect(reduce(state, { type: 'SWAP_QUESTION' })).toBe(state);
  });

  it('is still allowed after a face-off strike', () => {
    const state = reduce(inRound(), STRIKE);
    expect(roundOf(reduce(state, { type: 'SWAP_QUESTION' })).question).toBe(Q_B);
  });

  it.each<[string, GameState]>([
    ['after a reveal', inRound({ revealed: [false, true, false, false], bank: 30 })],
    ['in play', inRound({ phase: 'play', control: 0 })],
    ['with an empty pool', inRound({}, { pool: [] })],
    ['on the title screen', titleState()],
    ['on game over', gameOverState()],
  ])('is a no-op %s', (_, state) => {
    expect(reduce(state, { type: 'SWAP_QUESTION' })).toBe(state);
  });
});

describe('TOGGLE_QUESTION', () => {
  it('flips questionVisible without fx', () => {
    const state = inRound();
    const shown = reduce(state, { type: 'TOGGLE_QUESTION' });
    expect(roundOf(shown).questionVisible).toBe(true);
    expect(shown.fx).toBe(state.fx);
    expect(roundOf(reduce(shown, { type: 'TOGGLE_QUESTION' })).questionVisible).toBe(false);
  });

  it('works in the done phase', () => {
    expect(roundOf(reduce(inRound(DONE), { type: 'TOGGLE_QUESTION' })).questionVisible).toBe(true);
  });

  it('is a no-op without a round on screen', () => {
    const title = titleState();
    expect(reduce(title, { type: 'TOGGLE_QUESTION' })).toBe(title);
    const over = gameOverState();
    expect(reduce(over, { type: 'TOGGLE_QUESTION' })).toBe(over);
  });
});

describe('REVEAL', () => {
  it('adds points × multiplier to the bank in face-off and shows the question', () => {
    const state = inRound();
    const next = reduce(state, reveal(1));
    expect(roundOf(next)).toMatchObject({
      revealed: [false, true, false, false],
      questionVisible: true,
      bank: 30,
      phase: 'faceoff',
      winner: null,
    });
    expect(next.fx).toEqual({ id: 11, cues: ['ding'] });
    expect(next.teams).toBe(state.teams);
  });

  it('does not award in face-off even when every answer is revealed', () => {
    const next = reduce(inRound(), reveal(0), reveal(1), reveal(2), reveal(3));
    expect(roundOf(next)).toMatchObject({ phase: 'faceoff', bank: 100, winner: null });
  });

  it('adds to the bank in play without awarding while answers remain', () => {
    const next = reduce(inRound({ phase: 'play', control: 0, bank: 40, revealed: [true, false, false, false] }), reveal(2));
    expect(roundOf(next)).toMatchObject({ phase: 'play', bank: 60, winner: null });
    expect(next.fx.cues).toEqual(['ding']);
  });

  it('awards the controlling team when the last answer is revealed in play', () => {
    const state = inRound({ phase: 'play', control: 1, bank: 90, revealed: [true, true, true, false], strikes: 2 });
    const next = reduce(state, reveal(3));
    expect(roundOf(next)).toMatchObject({ phase: 'done', bank: 100, winner: 1, awarded: 100 });
    expect(next.teams[1].score).toBe(100);
    expect(next.teams[0]).toBe(state.teams[0]);
    expect(next.fx).toEqual({ id: 11, cues: ['ding', 'fanfare'] });
  });

  it('adds the steal answer to the bank and awards the other team', () => {
    const state = inRound({ phase: 'steal', control: 0, strikes: 3, bank: 40, revealed: [true, false, false, false] });
    const next = reduce(state, reveal(3));
    expect(roundOf(next)).toMatchObject({ phase: 'done', bank: 50, winner: 1, awarded: 50 });
    expect(next.teams.map((t) => t.score)).toEqual([0, 50]);
    expect(next.fx.cues).toEqual(['ding', 'fanfare']);
  });

  it('only reveals in the done phase', () => {
    const state = inRound(DONE, { teams: [{ name: 'Alpha', score: 40 }, { name: 'Bravo', score: 0 }] });
    const next = reduce(state, reveal(1));
    expect(roundOf(next)).toMatchObject({ revealed: [true, true, false, false], bank: 40, awarded: 40, winner: 0 });
    expect(next.teams).toBe(state.teams);
    expect(next.fx.cues).toEqual(['ding']);
  });

  it('multiplies the bank but never the tile points', () => {
    const next = reduce(inRound({ multiplier: 3 }), reveal(0));
    expect(roundOf(next).bank).toBe(120);
    expect(roundOf(next).question.answers[0].points).toBe(40);
  });

  it.each([-1, 4, 1.5, Number.NaN])('is a no-op for invalid index %s', (index) => {
    const state = inRound();
    expect(reduce(state, reveal(index))).toBe(state);
  });

  it('is a no-op for an already revealed answer or without a round on screen', () => {
    const revealed = inRound({ revealed: [true, false, false, false], bank: 40 });
    expect(reduce(revealed, reveal(0))).toBe(revealed);
    const over = gameOverState();
    expect(reduce(over, reveal(1))).toBe(over);
    const title = titleState();
    expect(reduce(title, reveal(0))).toBe(title);
  });
});

describe('STRIKE', () => {
  it('flashes one X in face-off without counting it', () => {
    const state = inRound();
    const next = reduce(state, STRIKE);
    expect(roundOf(next)).toMatchObject({ strikes: 0, phase: 'faceoff', questionVisible: true });
    expect(next.fx).toEqual({ id: 11, cues: ['strike'], strikes: 1 });
  });

  it('counts strikes in play and moves to steal on the third', () => {
    let state = inRound({ phase: 'play', control: 0 });
    for (const n of [1, 2]) {
      state = reduce(state, STRIKE);
      expect(roundOf(state)).toMatchObject({ strikes: n, phase: 'play' });
      expect(state.fx).toMatchObject({ cues: ['strike'], strikes: n });
    }
    state = reduce(state, STRIKE);
    expect(roundOf(state)).toMatchObject({ strikes: 3, phase: 'steal', winner: null });
    expect(state.fx).toEqual({ id: 13, cues: ['strike'], strikes: 3 });
  });

  it('awards the controlling team when the steal fails', () => {
    const state = inRound({ phase: 'steal', control: 1, strikes: 3, bank: 70, revealed: [true, true, false, false] });
    const next = reduce(state, STRIKE);
    expect(roundOf(next)).toMatchObject({ phase: 'done', winner: 1, awarded: 70, strikes: 3 });
    expect(next.teams.map((t) => t.score)).toEqual([0, 70]);
    expect(next.fx).toEqual({ id: 11, cues: ['strike', 'fanfare'], strikes: 1 });
  });

  it('is a no-op in the done phase or without a round on screen', () => {
    for (const state of [inRound(DONE), titleState(), gameOverState()]) {
      expect(reduce(state, STRIKE)).toBe(state);
    }
  });
});

describe('SET_CONTROL', () => {
  it('moves face-off to play with the chosen team', () => {
    const state = inRound({ bank: 30, revealed: [false, true, false, false] });
    const next = reduce(state, control(1));
    expect(roundOf(next)).toMatchObject({ control: 1, phase: 'play', bank: 30 });
    expect(next.fx).toBe(state.fx);
  });

  it('switches control during play and keeps the strikes', () => {
    const next = reduce(inRound({ phase: 'play', control: 0, strikes: 2 }), control(1));
    expect(roundOf(next)).toMatchObject({ control: 1, phase: 'play', strikes: 2 });
  });

  it.each<[string, GameState]>([
    ['the same team in play', inRound({ phase: 'play', control: 0 })],
    ['steal', inRound({ phase: 'steal', control: 1, strikes: 3 })],
    ['done', inRound(DONE)],
    ['game over with an unfinished round', inRound({}, { screen: 'gameOver' })],
    ['title', titleState()],
  ])('is a no-op in %s', (_, state) => {
    expect(reduce(state, control(0))).toBe(state);
  });
});

describe('AWARD', () => {
  it('awards the bank manually, even when it is 0', () => {
    const state = inRound();
    const next = reduce(state, { type: 'AWARD', team: 0 });
    expect(roundOf(next)).toMatchObject({ phase: 'done', winner: 0, awarded: 0 });
    expect(next.teams.map((t) => t.score)).toEqual([0, 0]);
    expect(next.fx).toEqual({ id: 11, cues: ['fanfare'] });
  });

  it('adds the bank to the chosen team in any live phase', () => {
    const base = { teams: [{ name: 'Alpha', score: 10 }, { name: 'Bravo', score: 20 }] as GameState['teams'] };
    const play = reduce(inRound({ phase: 'play', control: 0, bank: 70 }, base), { type: 'AWARD', team: 1 });
    expect(play.teams.map((t) => t.score)).toEqual([10, 90]);
    expect(roundOf(play)).toMatchObject({ winner: 1, awarded: 70 });
    const steal = reduce(inRound({ phase: 'steal', control: 0, strikes: 3, bank: 50 }, base), { type: 'AWARD', team: 0 });
    expect(steal.teams.map((t) => t.score)).toEqual([60, 20]);
  });

  it('is a no-op in done or without a round on screen', () => {
    for (const state of [inRound(DONE), titleState(), gameOverState()]) {
      expect(reduce(state, { type: 'AWARD', team: 1 })).toBe(state);
    }
  });
});

describe('ADJUST_SCORE', () => {
  it('adjusts the score on any screen without fx', () => {
    const state = titleState();
    const next = reduce(state, { type: 'ADJUST_SCORE', team: 1, delta: 10 });
    expect(next.teams.map((t) => t.score)).toEqual([0, 10]);
    expect(next.fx).toBe(state.fx);
    expect(reduce(next, { type: 'ADJUST_SCORE', team: 1, delta: -4 }).teams[1].score).toBe(6);
    expect(reduce(gameOverState(), { type: 'ADJUST_SCORE', team: 0, delta: 5 }).teams[0].score).toBe(185);
  });

  it('clamps at 0', () => {
    const state = inRound({}, { teams: [{ name: 'Alpha', score: 5 }, { name: 'Bravo', score: 0 }] });
    expect(reduce(state, { type: 'ADJUST_SCORE', team: 0, delta: -10 }).teams[0].score).toBe(0);
  });

  it('is a no-op when the score would not change', () => {
    const state = titleState();
    expect(reduce(state, { type: 'ADJUST_SCORE', team: 0, delta: 0 })).toBe(state);
    expect(reduce(state, { type: 'ADJUST_SCORE', team: 0, delta: -5 })).toBe(state);
    expect(reduce(state, { type: 'ADJUST_SCORE', team: 0, delta: Number.NaN })).toBe(state);
  });
});

describe('RENAME_TEAM', () => {
  it('sets the name without trimming, capped at MAX_TEAM_NAME', () => {
    const state = titleState();
    const next = reduce(state, { type: 'RENAME_TEAM', team: 0, name: '  The Cruzes ' });
    expect(next.teams[0].name).toBe('  The Cruzes ');
    expect(next.teams[1]).toBe(state.teams[1]);
    expect(next.config).toBe(state.config);
    expect(next.fx).toBe(state.fx);
    const long = reduce(state, { type: 'RENAME_TEAM', team: 1, name: 'x'.repeat(MAX_TEAM_NAME + 10) });
    expect(long.teams[1].name).toBe('x'.repeat(MAX_TEAM_NAME));
    expect(reduce(state, { type: 'RENAME_TEAM', team: 1, name: '' }).teams[1].name).toBe('');
  });

  it('is a no-op when the name is unchanged', () => {
    const state = titleState();
    expect(reduce(state, { type: 'RENAME_TEAM', team: 0, name: 'Alpha' })).toBe(state);
  });
});

describe('END_GAME', () => {
  it('ends from the title screen', () => {
    const next = reduce(titleState(), { type: 'END_GAME' });
    expect(next.screen).toBe('gameOver');
    expect(next.fx).toEqual({ id: 1, cues: ['win'] });
  });

  it('keeps the round and does not award an unfinished bank', () => {
    const state = inRound({ phase: 'play', control: 0, bank: 70, revealed: [true, true, false, false] });
    const next = reduce(state, { type: 'END_GAME' });
    expect(next.screen).toBe('gameOver');
    expect(next.round).toBe(state.round);
    expect(next.teams).toBe(state.teams);
    expect(next.fx).toEqual({ id: 11, cues: ['win'] });
  });

  it('is a no-op on game over or fast money', () => {
    for (const state of [gameOverState(), fmState()]) {
      expect(reduce(state, { type: 'END_GAME' })).toBe(state);
    }
  });
});

describe('TOGGLE_SOUND', () => {
  it('flips soundOn without fx on any screen', () => {
    const state = inRound();
    const off = reduce(state, { type: 'TOGGLE_SOUND' });
    expect(off.soundOn).toBe(false);
    expect(off.fx).toBe(state.fx);
    expect(reduce(off, { type: 'TOGGLE_SOUND' }).soundOn).toBe(true);
    expect(reduce(fmState(), { type: 'TOGGLE_SOUND' }).soundOn).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Full round flows
// ---------------------------------------------------------------------------

describe('round flows', () => {
  /** Face-off reveal of 40, Alpha plays, reveals 20, then strikes out. Bank 60. */
  function toSteal(): GameState {
    let state = reduce(titleState(), START, reveal(0));
    expect(roundOf(state)).toMatchObject({ phase: 'faceoff', bank: 40 });
    state = reduce(state, control(0), reveal(2));
    expect(roundOf(state)).toMatchObject({ phase: 'play', control: 0, bank: 60 });
    state = reduce(state, STRIKE, STRIKE, STRIKE);
    expect(roundOf(state)).toMatchObject({ phase: 'steal', strikes: 3, bank: 60, winner: null });
    return state;
  }

  it('steal succeeds by revealing: the bank plus the steal answer goes to the other team', () => {
    const next = reduce(toSteal(), reveal(1));
    expect(roundOf(next)).toMatchObject({ phase: 'done', bank: 90, winner: 1, awarded: 90 });
    expect(next.teams.map((t) => t.score)).toEqual([0, 90]);
    expect(next.fx.cues).toEqual(['ding', 'fanfare']);
  });

  it('steal fails by striking: the bank goes to the controlling team', () => {
    const next = reduce(toSteal(), STRIKE);
    expect(roundOf(next)).toMatchObject({ phase: 'done', bank: 60, winner: 0, awarded: 60 });
    expect(next.teams.map((t) => t.score)).toEqual([60, 0]);
    expect(next.fx).toMatchObject({ cues: ['strike', 'fanfare'], strikes: 1 });
  });

  it('revealing every answer in play auto-awards', () => {
    let state = reduce(titleState(), START, control(1), reveal(0), reveal(1), reveal(2));
    expect(roundOf(state)).toMatchObject({ phase: 'play', bank: 90, winner: null });
    state = reduce(state, reveal(3));
    expect(roundOf(state)).toMatchObject({ phase: 'done', winner: 1, awarded: 100 });
    expect(state.teams.map((t) => t.score)).toEqual([0, 100]);
    expect(state.fx.cues).toEqual(['ding', 'fanfare']);
  });

  it('double and triple rounds multiply the bank, not the tile points', () => {
    let state = inRound({ ...DONE, number: 2 }, { roundsPlayed: 2, pool: [Q_B, Q_C, Q_D] });
    state = reduce(state, START, reveal(0));
    expect(roundOf(state)).toMatchObject({ number: 3, multiplier: 2, bank: 100 });
    expect(roundOf(state).question.answers.map((a) => a.points)).toEqual([50, 30, 20]);
    state = reduce(state, control(0), reveal(1), reveal(2));
    expect(roundOf(state)).toMatchObject({ phase: 'done', winner: 0, awarded: 200 });
    expect(state.teams.map((t) => t.score)).toEqual([200, 0]);

    state = reduce(state, START, reveal(0));
    expect(roundOf(state)).toMatchObject({ number: 4, multiplier: 3, bank: 105 });
    expect(roundOf(state).question.answers[0].points).toBe(35);
    state = reduce(state, { type: 'AWARD', team: 1 });
    expect(state.teams.map((t) => t.score)).toEqual([200, 105]);
    expect(reduce(state, START)).toBe(state);
  });

  it('a cleanup reveal in done adds no points', () => {
    const done = reduce(toSteal(), STRIKE);
    const next = reduce(done, reveal(1), reveal(3));
    expect(roundOf(next)).toMatchObject({ revealed: [true, true, true, true], bank: 60, awarded: 60, phase: 'done' });
    expect(next.teams).toBe(done.teams);
    expect(next.fx).toEqual({ id: done.fx.id + 2, cues: ['ding'] });
  });

  it('REVEAL or STRIKE makes the question visible', () => {
    const fresh = reduce(titleState(), START);
    expect(roundOf(fresh).questionVisible).toBe(false);
    expect(roundOf(reduce(fresh, reveal(2))).questionVisible).toBe(true);
    expect(roundOf(reduce(fresh, STRIKE)).questionVisible).toBe(true);
    const hiddenInPlay = reduce(fresh, control(0));
    expect(roundOf(reduce(hiddenInPlay, STRIKE)).questionVisible).toBe(true);
    const hiddenInSteal = inRound({ phase: 'steal', control: 0, strikes: 3 });
    expect(roundOf(reduce(hiddenInSteal, STRIKE)).questionVisible).toBe(true);
    expect(roundOf(reduce(hiddenInSteal, reveal(0))).questionVisible).toBe(true);
  });

  it('increments fx.id only for actions with effects, with the cues from the table', () => {
    const steps: [Action, GameState['fx'] | 'unchanged'][] = [
      [START, { id: 1, cues: ['roundStart'] }],
      [{ type: 'TOGGLE_QUESTION' }, 'unchanged'],
      [STRIKE, { id: 2, cues: ['strike'], strikes: 1 }],
      [reveal(0), { id: 3, cues: ['ding'] }],
      [control(1), 'unchanged'],
      [{ type: 'ADJUST_SCORE', team: 0, delta: 5 }, 'unchanged'],
      [STRIKE, { id: 4, cues: ['strike'], strikes: 1 }],
      [STRIKE, { id: 5, cues: ['strike'], strikes: 2 }],
      [reveal(1), { id: 6, cues: ['ding'] }],
      [STRIKE, { id: 7, cues: ['strike'], strikes: 3 }],
      [STRIKE, { id: 8, cues: ['strike', 'fanfare'], strikes: 1 }],
      [reveal(3), { id: 9, cues: ['ding'] }],
      [{ type: 'RENAME_TEAM', team: 1, name: 'B' }, 'unchanged'],
      [{ type: 'TOGGLE_SOUND' }, 'unchanged'],
      [START, { id: 10, cues: ['roundStart'] }],
      [{ type: 'SWAP_QUESTION' }, 'unchanged'],
      [{ type: 'AWARD', team: 0 }, { id: 11, cues: ['fanfare'] }],
      [{ type: 'END_GAME' }, { id: 12, cues: ['win'] }],
    ];
    let state = titleState();
    for (const [action, fx] of steps) {
      const next = reduce(state, action);
      expect(next, action.type).not.toBe(state);
      if (fx === 'unchanged') expect(next.fx, action.type).toBe(state.fx);
      else expect(next.fx, action.type).toEqual(fx);
      state = next;
    }
  });

  it('SWAP_QUESTION consumes the pool so later rounds skip the swapped-in question', () => {
    let state = reduce(titleState(), START, { type: 'SWAP_QUESTION' });
    expect(roundOf(state).question).toBe(Q_B);
    state = reduce(state, { type: 'AWARD', team: 0 }, START);
    expect(roundOf(state).question).toBe(Q_C);
    expect(state.pool).toEqual([Q_D, Q_E]);
  });

  it('END_GAME mid-round and an extra round afterwards', () => {
    let state = reduce(titleState(), START, reveal(0), { type: 'END_GAME' });
    expect(state.screen).toBe('gameOver');
    expect(roundOf(state)).toMatchObject({ phase: 'faceoff', bank: 40 });
    expect(reduce(state, START)).toBe(state);
    state = reduce(state, { type: 'EXTRA_ROUND' });
    expect(roundOf(state)).toMatchObject({ number: 2, question: Q_B, bank: 0 });
    expect(state.config.multipliers).toEqual([1, 3]);
  });
});

// ---------------------------------------------------------------------------
// Fast Money
// ---------------------------------------------------------------------------

const blankEntry = { text: '', points: 0, match: null, textShown: false, pointsShown: false };

describe('FM_START', () => {
  it('creates a fresh Fast Money for the team', () => {
    const state = gameOverState();
    const next = reduce(state, { type: 'FM_START', team: 1 });
    expect(next.screen).toBe('fastMoney');
    expect(next.fastMoney).toEqual({
      team: 1,
      questions: FM_QUESTIONS,
      player: 0,
      entries: [Array(5).fill(blankEntry), Array(5).fill(blankEntry)],
      hideFirst: false,
      timer: { durationMs: 20_000, remainingMs: 20_000, startedAt: null },
      finished: false,
    });
    expect(next.round).toBe(state.round);
    expect(next.fx).toEqual({ id: 11, cues: ['roundStart'] });
  });

  it('restarts fresh after FM_EXIT', () => {
    const played = reduce(fmState(), { type: 'FM_SET_ENTRY', player: 0, q: 0, text: 'x', points: 50 }, { type: 'FM_EXIT' });
    const again = reduce(played, { type: 'FM_START', team: 0 });
    expect(fmOf(again).team).toBe(0);
    expect(fmOf(again).entries[0][0]).toEqual(blankEntry);
  });

  it.each<[string, GameState]>([
    ['with no reserved questions', gameOverState({ fastMoneyQuestions: [] })],
    ['on the title screen', titleState()],
    ['during a round', inRound(DONE)],
    ['while Fast Money is on screen', fmState()],
  ])('is a no-op %s', (_, state) => {
    expect(reduce(state, { type: 'FM_START', team: 0 })).toBe(state);
  });
});

describe('FM_SET_ENTRY', () => {
  it('patches the text only', () => {
    const state = fmState();
    const next = reduce(state, { type: 'FM_SET_ENTRY', player: 1, q: 2, text: 'Banana' });
    expect(fmOf(next).entries[1][2]).toEqual({ ...blankEntry, text: 'Banana' });
    expect(fmOf(next).entries[0]).toBe(fmOf(state).entries[0]);
    expect(fmOf(next).entries[1][1]).toBe(fmOf(state).entries[1][1]);
    expect(next.fx).toBe(state.fx);
  });

  it('sets points from a match, and 0 for no match', () => {
    const matched = reduce(fmState(), { type: 'FM_SET_ENTRY', player: 0, q: 1, match: 2 });
    expect(fmOf(matched).entries[0][1]).toMatchObject({ match: 2, points: 15 });
    const none = reduce(matched, { type: 'FM_SET_ENTRY', player: 0, q: 1, match: null });
    expect(fmOf(none).entries[0][1]).toMatchObject({ match: null, points: 0 });
  });

  it('lets explicit points win over a match and clamps them at 0', () => {
    const both = reduce(fmState(), { type: 'FM_SET_ENTRY', player: 0, q: 0, match: 0, points: 12 });
    expect(fmOf(both).entries[0][0]).toMatchObject({ match: 0, points: 12 });
    const edited = reduce(both, { type: 'FM_SET_ENTRY', player: 0, q: 0, points: 33 });
    expect(fmOf(edited).entries[0][0]).toMatchObject({ match: 0, points: 33 });
    const negative = reduce(edited, { type: 'FM_SET_ENTRY', player: 0, q: 0, points: -8 });
    expect(fmOf(negative).entries[0][0].points).toBe(0);
    const nan = reduce(edited, { type: 'FM_SET_ENTRY', player: 0, q: 0, points: Number.NaN });
    expect(fmOf(nan).entries[0][0].points).toBe(0);
  });

  it('is a no-op for invalid targets or unchanged values', () => {
    const state = reduce(fmState(), { type: 'FM_SET_ENTRY', player: 0, q: 0, text: 'Apple', match: 1 });
    const noOps: Action[] = [
      { type: 'FM_SET_ENTRY', player: 0, q: 5, text: 'x' },
      { type: 'FM_SET_ENTRY', player: 0, q: -1, text: 'x' },
      { type: 'FM_SET_ENTRY', player: 0, q: 0, match: 9 },
      { type: 'FM_SET_ENTRY', player: 0, q: 0, text: 'Apple' },
      { type: 'FM_SET_ENTRY', player: 0, q: 0, match: 1 },
      { type: 'FM_SET_ENTRY', player: 0, q: 0, points: 20 },
      { type: 'FM_SET_ENTRY', player: 0, q: 0 },
    ];
    for (const action of noOps) expect(reduce(state, action), JSON.stringify(action)).toBe(state);
    const noFm = gameOverState();
    expect(reduce(noFm, { type: 'FM_SET_ENTRY', player: 0, q: 0, text: 'x' })).toBe(noFm);
  });
});

describe('FM_REVEAL', () => {
  const setPoints = (player: 0 | 1, q: number, points: number): Action => ({
    type: 'FM_SET_ENTRY',
    player,
    q,
    text: `p${player}q${q}`,
    points,
  });
  const fmReveal = (player: 0 | 1, q: number): Action => ({ type: 'FM_REVEAL', player, q });

  it('reveals the text, then the points, then does nothing', () => {
    const state = reduce(fmState(), setPoints(0, 0, 60));
    const text = reduce(state, fmReveal(0, 0));
    expect(fmOf(text).entries[0][0]).toMatchObject({ textShown: true, pointsShown: false });
    expect(text.fx).toEqual({ id: state.fx.id + 1, cues: ['flip'] });
    const points = reduce(text, fmReveal(0, 0));
    expect(fmOf(points).entries[0][0]).toMatchObject({ textShown: true, pointsShown: true });
    expect(points.fx).toEqual({ id: state.fx.id + 2, cues: ['ding'] });
    expect(reduce(points, fmReveal(0, 0))).toBe(points);
  });

  it('buzzes for a zero-point answer', () => {
    const next = reduce(fmState(), fmReveal(1, 3), fmReveal(1, 3));
    expect(next.fx.cues).toEqual(['buzzer']);
  });

  it("appends 'win' only on the reveal that crosses the target", () => {
    let state = reduce(fmState(), setPoints(0, 0, 120), setPoints(1, 0, 80), setPoints(1, 1, 30), setPoints(0, 1, 0));
    state = reduce(state, fmReveal(0, 0), fmReveal(0, 0));
    expect(state.fx.cues).toEqual(['ding']);
    state = reduce(state, fmReveal(1, 0));
    expect(state.fx.cues).toEqual(['flip']);
    state = reduce(state, fmReveal(1, 0));
    expect(state.fx.cues).toEqual(['ding', 'win']);
    state = reduce(state, fmReveal(1, 1), fmReveal(1, 1));
    expect(state.fx.cues).toEqual(['ding']);
    state = reduce(state, fmReveal(0, 1), fmReveal(0, 1));
    expect(state.fx.cues).toEqual(['buzzer']);
  });

  it('ignores points that are entered but not shown', () => {
    let state = reduce(fmState(), setPoints(0, 0, 150), setPoints(0, 1, 60), setPoints(1, 0, 40));
    state = reduce(state, fmReveal(0, 0), fmReveal(0, 0), fmReveal(1, 0), fmReveal(1, 0));
    expect(state.fx.cues).toEqual(['ding']);
    state = reduce(state, fmReveal(0, 1), fmReveal(0, 1));
    expect(state.fx.cues).toEqual(['ding', 'win']);
  });

  it('is a no-op for an invalid row or without Fast Money', () => {
    const state = fmState();
    expect(reduce(state, fmReveal(0, 5))).toBe(state);
    expect(reduce(state, fmReveal(0, -1))).toBe(state);
    const noFm = gameOverState();
    expect(reduce(noFm, fmReveal(0, 0))).toBe(noFm);
  });
});

describe('FM_SET_PLAYER', () => {
  it('switches player, resets the timer to their seconds and sets hideFirst', () => {
    const running = reduce(fmState(), { type: 'FM_TIMER', op: 'start', now: 1_000 });
    const p2 = reduce(running, { type: 'FM_SET_PLAYER', player: 1 });
    expect(fmOf(p2)).toMatchObject({
      player: 1,
      hideFirst: true,
      timer: { durationMs: 25_000, remainingMs: 25_000, startedAt: null },
    });
    expect(p2.fx).toBe(running.fx);
    const p1 = reduce(p2, { type: 'FM_SET_PLAYER', player: 0 });
    expect(fmOf(p1)).toMatchObject({
      player: 0,
      hideFirst: false,
      timer: { durationMs: 20_000, remainingMs: 20_000, startedAt: null },
    });
  });

  it('resets a used timer for the same player', () => {
    const used = reduce(
      fmState(),
      { type: 'FM_TIMER', op: 'start', now: 0 },
      { type: 'FM_TIMER', op: 'pause', now: 5_000 },
    );
    expect(fmOf(reduce(used, { type: 'FM_SET_PLAYER', player: 0 })).timer.remainingMs).toBe(20_000);
  });

  it('is a no-op when nothing would change or without Fast Money', () => {
    const state = fmState();
    expect(reduce(state, { type: 'FM_SET_PLAYER', player: 0 })).toBe(state);
    const noFm = gameOverState();
    expect(reduce(noFm, { type: 'FM_SET_PLAYER', player: 1 })).toBe(noFm);
  });
});

describe('FM_HIDE_FIRST', () => {
  it('sets hideFirst', () => {
    const state = fmState();
    const hidden = reduce(state, { type: 'FM_HIDE_FIRST', hide: true });
    expect(fmOf(hidden).hideFirst).toBe(true);
    expect(hidden.fx).toBe(state.fx);
    expect(fmOf(reduce(hidden, { type: 'FM_HIDE_FIRST', hide: false })).hideFirst).toBe(false);
  });

  it('is a no-op when unchanged or without Fast Money', () => {
    const state = fmState();
    expect(reduce(state, { type: 'FM_HIDE_FIRST', hide: false })).toBe(state);
    const noFm = gameOverState();
    expect(reduce(noFm, { type: 'FM_HIDE_FIRST', hide: true })).toBe(noFm);
  });
});

describe('FM_TIMER', () => {
  const timer = (op: 'start' | 'pause' | 'reset', now: number): Action => ({ type: 'FM_TIMER', op, now });

  it('starts, pauses, resumes and resets against explicit clock values', () => {
    const state = fmState();
    const started = reduce(state, timer('start', 1_000));
    expect(fmOf(started).timer).toEqual({ durationMs: 20_000, remainingMs: 20_000, startedAt: 1_000 });
    expect(started.fx).toBe(state.fx);

    const paused = reduce(started, timer('pause', 6_000));
    expect(fmOf(paused).timer).toEqual({ durationMs: 20_000, remainingMs: 15_000, startedAt: null });

    const resumed = reduce(paused, timer('start', 10_000));
    expect(fmOf(resumed).timer).toEqual({ durationMs: 20_000, remainingMs: 15_000, startedAt: 10_000 });

    const reset = reduce(resumed, timer('reset', 12_000));
    expect(fmOf(reset).timer).toEqual({ durationMs: 20_000, remainingMs: 20_000, startedAt: null });
  });

  it('pauses at 0 when paused after expiry', () => {
    const state = reduce(fmState(), timer('start', 0), timer('pause', 60_000));
    expect(fmOf(state).timer).toEqual({ durationMs: 20_000, remainingMs: 0, startedAt: null });
  });

  it('is a no-op when the op changes nothing', () => {
    const fresh = fmState();
    expect(reduce(fresh, timer('pause', 5_000))).toBe(fresh);
    expect(reduce(fresh, timer('reset', 5_000))).toBe(fresh);
    const running = reduce(fresh, timer('start', 1_000));
    expect(reduce(running, timer('start', 2_000))).toBe(running);
    const expired = reduce(running, { type: 'FM_TIME_UP' });
    expect(reduce(expired, timer('start', 30_000))).toBe(expired);
    const noFm = gameOverState();
    expect(reduce(noFm, timer('start', 0))).toBe(noFm);
  });
});

describe('FM_TIME_UP', () => {
  it('zeroes a running timer and cues timeUp', () => {
    const running = reduce(fmState(), { type: 'FM_TIMER', op: 'start', now: 1_000 });
    const next = reduce(running, { type: 'FM_TIME_UP' });
    expect(fmOf(next).timer).toEqual({ durationMs: 20_000, remainingMs: 0, startedAt: null });
    expect(next.fx).toEqual({ id: running.fx.id + 1, cues: ['timeUp'] });
  });

  it('is a no-op unless the timer is running', () => {
    const paused = fmState();
    expect(reduce(paused, { type: 'FM_TIME_UP' })).toBe(paused);
    const noFm = gameOverState();
    expect(reduce(noFm, { type: 'FM_TIME_UP' })).toBe(noFm);
  });
});

describe('FM_DUPLICATE', () => {
  it('only plays the duplicate cue', () => {
    const state = fmState();
    const next = reduce(state, { type: 'FM_DUPLICATE' });
    expect(next).toEqual({ ...state, fx: { id: state.fx.id + 1, cues: ['duplicate'] } });
    const noFm = gameOverState();
    expect(reduce(noFm, { type: 'FM_DUPLICATE' })).toBe(noFm);
  });
});

describe('FM_FINISH', () => {
  function withShown(points: number[]): GameState {
    let state = fmState();
    points.forEach((p, q) => {
      state = reduce(
        state,
        { type: 'FM_SET_ENTRY', player: 0, q, points: p },
        { type: 'FM_REVEAL', player: 0, q },
        { type: 'FM_REVEAL', player: 0, q },
      );
    });
    return state;
  }

  it("cues 'win' when the revealed total reached the target", () => {
    const next = reduce(withShown([100, 60, 40]), { type: 'FM_FINISH' });
    expect(fmOf(next).finished).toBe(true);
    expect(next.fx.cues).toEqual(['win']);
  });

  it("shows player 1's answers again", () => {
    const state = reduce(fmState(), { type: 'FM_SET_PLAYER', player: 1 });
    expect(fmOf(state).hideFirst).toBe(true);
    expect(fmOf(reduce(state, { type: 'FM_FINISH' })).hideFirst).toBe(false);
  });

  it("cues 'buzzer' when it fell short, counting only revealed points", () => {
    const state = reduce(withShown([100, 60]), { type: 'FM_SET_ENTRY', player: 1, q: 0, points: 90 });
    const next = reduce(state, { type: 'FM_FINISH' });
    expect(fmOf(next).finished).toBe(true);
    expect(next.fx.cues).toEqual(['buzzer']);
  });

  it('is a no-op once finished or without Fast Money', () => {
    const finished = reduce(fmState(), { type: 'FM_FINISH' });
    expect(reduce(finished, { type: 'FM_FINISH' })).toBe(finished);
    const noFm = gameOverState();
    expect(reduce(noFm, { type: 'FM_FINISH' })).toBe(noFm);
  });
});

describe('FM_EXIT', () => {
  it('returns to game over and keeps Fast Money', () => {
    const state = fmState();
    const next = reduce(state, { type: 'FM_EXIT' });
    expect(next.screen).toBe('gameOver');
    expect(next.fastMoney).toBe(state.fastMoney);
    expect(next.fx).toBe(state.fx);
  });

  it('is a no-op off the Fast Money screen', () => {
    const exited = reduce(fmState(), { type: 'FM_EXIT' });
    expect(reduce(exited, { type: 'FM_EXIT' })).toBe(exited);
    const title = titleState();
    expect(reduce(title, { type: 'FM_EXIT' })).toBe(title);
  });
});

// ---------------------------------------------------------------------------
// General guarantees
// ---------------------------------------------------------------------------

describe('gameReducer', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each<Action>([
    { type: 'EXTRA_ROUND' },
    { type: 'SWAP_QUESTION' },
    { type: 'TOGGLE_QUESTION' },
    { type: 'REVEAL', index: 0 },
    { type: 'STRIKE' },
    { type: 'SET_CONTROL', team: 0 },
    { type: 'AWARD', team: 0 },
    { type: 'FM_START', team: 0 },
    { type: 'FM_SET_ENTRY', player: 0, q: 0, text: 'x' },
    { type: 'FM_REVEAL', player: 0, q: 0 },
    { type: 'FM_SET_PLAYER', player: 1 },
    { type: 'FM_HIDE_FIRST', hide: true },
    { type: 'FM_TIMER', op: 'start', now: 0 },
    { type: 'FM_TIME_UP' },
    { type: 'FM_DUPLICATE' },
    { type: 'FM_FINISH' },
    { type: 'FM_EXIT' },
  ])('returns the same state for $type on the title screen', (action) => {
    const state = titleState();
    expect(reduce(state, action)).toBe(state);
  });

  it('returns the same state for an unknown action', () => {
    const state = titleState();
    expect(gameReducer(state, { type: 'NOPE' } as unknown as Action)).toBe(state);
  });

  it('never reads the clock or randomness', () => {
    const now = vi.spyOn(Date, 'now');
    const random = vi.spyOn(Math, 'random');
    let state = reduce(titleState(), START, reveal(0), control(0), STRIKE, STRIKE, STRIKE, reveal(1));
    state = reduce(state, { type: 'END_GAME' }, { type: 'FM_START', team: 0 });
    reduce(
      state,
      { type: 'FM_TIMER', op: 'start', now: 0 },
      { type: 'FM_TIMER', op: 'pause', now: 500 },
      { type: 'FM_SET_ENTRY', player: 0, q: 0, match: 0 },
      { type: 'FM_REVEAL', player: 0, q: 0 },
      { type: 'FM_FINISH' },
    );
    expect(now).not.toHaveBeenCalled();
    expect(random).not.toHaveBeenCalled();
  });
});
