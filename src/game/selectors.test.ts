import { describe, expect, it } from 'vitest';
import {
  allRevealed,
  canStartRound,
  canSwapQuestion,
  fmTotals,
  fmWon,
  isGameDecided,
  isTimerRunning,
  leader,
  multiplierFor,
  multiplierLabel,
  otherTeam,
  plannedRounds,
  teamName,
  timerRemaining,
} from './selectors';
import type { FastMoneyEntry, FastMoneyState, GameConfig, GameState, Question, Round } from './types';

const Q: Question = {
  id: 'q',
  prompt: 'Name a fruit',
  answers: [
    { text: 'Apple', points: 40 },
    { text: 'Banana', points: 30 },
    { text: 'Cherry', points: 20 },
  ],
};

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

function round(patch: Partial<Round> = {}): Round {
  return {
    number: 1,
    multiplier: 1,
    question: Q,
    revealed: [false, false, false],
    questionVisible: true,
    strikes: 0,
    bank: 0,
    control: null,
    phase: 'faceoff',
    winner: null,
    awarded: 0,
    ...patch,
  };
}

function state(patch: Partial<GameState> = {}): GameState {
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
    pool: [Q, Q],
    fastMoneyQuestions: [],
    fastMoney: null,
    soundOn: true,
    fx: { id: 0, cues: [] },
    ...patch,
  };
}

const done = (patch: Partial<Round> = {}) => round({ phase: 'done', control: 0, winner: 0, ...patch });

function entry(points: number, pointsShown: boolean): FastMoneyEntry {
  return { text: 'x', points, match: null, textShown: pointsShown, pointsShown };
}

function fastMoney(entries: FastMoneyState['entries']): FastMoneyState {
  return {
    team: 0,
    questions: [Q, Q],
    player: 0,
    entries,
    hideFirst: false,
    timer: { durationMs: 20_000, remainingMs: 20_000, startedAt: null },
    finished: false,
  };
}

describe('otherTeam', () => {
  it('flips the team', () => {
    expect(otherTeam(0)).toBe(1);
    expect(otherTeam(1)).toBe(0);
  });
});

describe('multiplierFor', () => {
  it('uses the per-round multiplier, then the last one', () => {
    const cfg = config();
    expect([1, 2, 3, 4, 5, 9].map((n) => multiplierFor(cfg, n))).toEqual([1, 1, 2, 3, 3, 3]);
  });

  it('falls back to 1 with no multipliers', () => {
    expect(multiplierFor(config({ multipliers: [] }), 3)).toBe(1);
  });
});

describe('multiplierLabel', () => {
  it('names single, double and triple', () => {
    expect([1, 2, 3, 4].map(multiplierLabel)).toEqual(['Single', 'Double', 'Triple', '4×']);
  });
});

describe('plannedRounds', () => {
  it("is the multiplier count in 'rounds' mode and null in 'target' mode", () => {
    expect(plannedRounds(config({ multipliers: [1, 1, 2] }))).toBe(3);
    expect(plannedRounds(config({ mode: 'target' }))).toBeNull();
  });
});

describe('teamName', () => {
  it('trims and falls back to Team N', () => {
    const s = state({ teams: [{ name: '  Reyes ', score: 0 }, { name: '   ', score: 0 }] });
    expect(teamName(s, 0)).toBe('Reyes');
    expect(teamName(s, 1)).toBe('Team 2');
  });
});

describe('allRevealed', () => {
  it('is true only when every answer is revealed', () => {
    expect(allRevealed(round({ revealed: [true, true, false] }))).toBe(false);
    expect(allRevealed(round({ revealed: [true, true, true] }))).toBe(true);
  });
});

describe('isGameDecided', () => {
  it('is false while a round is in progress', () => {
    for (const phase of ['faceoff', 'play', 'steal'] as const) {
      expect(isGameDecided(state({ screen: 'round', round: round({ phase }), roundsPlayed: 4 }))).toBe(false);
    }
  });

  it("counts rounds in 'rounds' mode", () => {
    expect(isGameDecided(state({ screen: 'round', round: done(), roundsPlayed: 3 }))).toBe(false);
    expect(isGameDecided(state({ screen: 'round', round: done(), roundsPlayed: 4 }))).toBe(true);
    expect(isGameDecided(state({ roundsPlayed: 0 }))).toBe(false);
  });

  it("checks the target in 'target' mode", () => {
    const cfg = config({ mode: 'target', targetScore: 300 });
    const at = (score: number) =>
      state({ config: cfg, screen: 'round', round: done(), roundsPlayed: 9, teams: [{ name: 'A', score: 10 }, { name: 'B', score }] });
    expect(isGameDecided(at(299))).toBe(false);
    expect(isGameDecided(at(300))).toBe(true);
  });
});

describe('canStartRound', () => {
  it('allows the first round from the title screen', () => {
    expect(canStartRound(state())).toBe(true);
    expect(canStartRound(state({ pool: [] }))).toBe(false);
  });

  it('allows the next round only after the current one is done and the game is undecided', () => {
    expect(canStartRound(state({ screen: 'round', round: done(), roundsPlayed: 2 }))).toBe(true);
    expect(canStartRound(state({ screen: 'round', round: round({ phase: 'play', control: 0 }), roundsPlayed: 2 }))).toBe(false);
    expect(canStartRound(state({ screen: 'round', round: done(), roundsPlayed: 4 }))).toBe(false);
    expect(canStartRound(state({ screen: 'round', round: done(), roundsPlayed: 2, pool: [] }))).toBe(false);
  });

  it('is false on game over and fast money', () => {
    expect(canStartRound(state({ screen: 'gameOver', round: done(), roundsPlayed: 2 }))).toBe(false);
    expect(canStartRound(state({ screen: 'fastMoney', round: done(), roundsPlayed: 2 }))).toBe(false);
  });
});

describe('canSwapQuestion', () => {
  const inRound = (r: Round, patch: Partial<GameState> = {}) => state({ screen: 'round', round: r, roundsPlayed: 1, ...patch });

  it('allows a swap in face-off before any reveal', () => {
    expect(canSwapQuestion(inRound(round()))).toBe(true);
  });

  it('refuses after a reveal, outside face-off, with an empty pool or off screen', () => {
    expect(canSwapQuestion(inRound(round({ revealed: [false, true, false] })))).toBe(false);
    expect(canSwapQuestion(inRound(round({ phase: 'play', control: 0 })))).toBe(false);
    expect(canSwapQuestion(inRound(round(), { pool: [] }))).toBe(false);
    expect(canSwapQuestion(inRound(round(), { screen: 'gameOver' }))).toBe(false);
    expect(canSwapQuestion(state())).toBe(false);
  });
});

describe('leader', () => {
  it('returns the higher-scoring team or null on a tie', () => {
    const at = (a: number, b: number) => state({ teams: [{ name: 'A', score: a }, { name: 'B', score: b }] });
    expect(leader(at(10, 5))).toBe(0);
    expect(leader(at(5, 10))).toBe(1);
    expect(leader(at(7, 7))).toBeNull();
  });
});

describe('timer selectors', () => {
  it('reports running and remaining time', () => {
    const paused = { durationMs: 20_000, remainingMs: 12_000, startedAt: null };
    expect(isTimerRunning(paused)).toBe(false);
    expect(timerRemaining(paused, 99_999)).toBe(12_000);

    const running = { durationMs: 20_000, remainingMs: 12_000, startedAt: 1_000 };
    expect(isTimerRunning(running)).toBe(true);
    expect(timerRemaining(running, 1_000)).toBe(12_000);
    expect(timerRemaining(running, 4_500)).toBe(8_500);
  });

  it('never goes below 0', () => {
    expect(timerRemaining({ durationMs: 20_000, remainingMs: 12_000, startedAt: 0 }, 50_000)).toBe(0);
    expect(timerRemaining({ durationMs: 20_000, remainingMs: -5, startedAt: null }, 0)).toBe(0);
  });
});

describe('fmTotals', () => {
  it('sums entered points per player and only shown points for the board', () => {
    const fm = fastMoney([
      [entry(40, true), entry(25, false)],
      [entry(30, true), entry(0, true)],
    ]);
    expect(fmTotals(fm)).toEqual({ byPlayer: [65, 30], total: 95, revealed: 70 });
  });
});

describe('fmWon', () => {
  it('is false without Fast Money', () => {
    expect(fmWon(state())).toBe(false);
  });

  it('compares the revealed total with the target', () => {
    const won = (shown: boolean) =>
      fmWon(
        state({
          fastMoney: fastMoney([
            [entry(150, true), entry(10, false)],
            [entry(50, shown), entry(0, false)],
          ]),
        }),
      );
    expect(won(false)).toBe(false);
    expect(won(true)).toBe(true);
  });
});
