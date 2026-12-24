import { afterEach, describe, expect, it, vi } from 'vitest';
import { FAST_MONEY_QUESTION_COUNT, MAX_TEAM_NAME } from './config';
import { createGame } from './createGame';
import type { GameConfig, Question, QuestionPack } from './types';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Never swaps: Fisher-Yates with j === i keeps the input order. */
const identity = () => 0.999999;

function question(id: string, answerCount: number): Question {
  return {
    id,
    prompt: `Prompt ${id}`,
    answers: Array.from({ length: answerCount }, (_, i) => ({ text: `${id}-${i + 1}`, points: 40 - i * 5 })),
  };
}

function pack(questions: Question[]): QuestionPack {
  return { id: 'fixture', name: 'Fixture', description: 'Test pack', builtIn: false, questions };
}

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

const RICH = ['r1', 'r2', 'r3', 'r4', 'r5', 'r6'].map((id, i) => question(id, 5 + (i % 2)));
const LEAN = ['m1', 'm2', 'm3', 'm4', 'm5'].map((id, i) => question(id, 3 + (i % 2)));
const TINY = [question('t1', 2), question('t2', 1), question('t3', 0)];
const MIXED = pack([LEAN[0], TINY[0], RICH[0], RICH[1], LEAN[1], RICH[2], TINY[1], LEAN[2], RICH[3], LEAN[3], RICH[4], TINY[2], RICH[5], LEAN[4]]);

const ids = (questions: Question[]) => questions.map((q) => q.id);

describe('createGame', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('gives the same game for the same seed', () => {
    const a = createGame(config(), MIXED, mulberry32(42));
    const b = createGame(config(), MIXED, mulberry32(42));
    expect(a).toEqual(b);
    const orders = new Set([1, 2, 3, 4, 5].map((seed) => ids(createGame(config({ fastMoney: false }), MIXED, mulberry32(seed)).pool).join()));
    expect(orders.size).toBeGreaterThan(1);
  });

  it('uses only the injected random', () => {
    const mathRandom = vi.spyOn(Math, 'random');
    const random = vi.fn(mulberry32(7));
    createGame(config(), MIXED, random);
    expect(mathRandom).not.toHaveBeenCalled();
    expect(random).toHaveBeenCalledTimes(RICH.length + LEAN.length - 1);
  });

  it('Fisher-Yates shuffles with the given random', () => {
    const p = pack(LEAN.slice(0, 4));
    expect(ids(createGame(config({ fastMoney: false }), p, identity).pool)).toEqual(['m1', 'm2', 'm3', 'm4']);
    // j = 0 every step rotates [a,b,c,d] to [b,c,d,a].
    expect(ids(createGame(config({ fastMoney: false }), p, () => 0).pool)).toEqual(['m2', 'm3', 'm4', 'm1']);
    // An out-of-contract 1 must not index past the end.
    expect(ids(createGame(config({ fastMoney: false }), p, () => 1).pool)).toEqual(['m1', 'm2', 'm3', 'm4']);
  });

  it('excludes questions with fewer than 3 answers', () => {
    const game = createGame(config(), MIXED, mulberry32(3));
    const used = [...game.pool, ...game.fastMoneyQuestions];
    expect(used).toHaveLength(RICH.length + LEAN.length);
    expect(ids(used).sort()).toEqual(ids([...RICH, ...LEAN]).sort());
  });

  it('reserves 5 Fast Money questions, preferring ones with 5+ answers, and removes them from the pool', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const game = createGame(config(), MIXED, mulberry32(seed));
      expect(game.fastMoneyQuestions).toHaveLength(FAST_MONEY_QUESTION_COUNT);
      expect(game.fastMoneyQuestions.every((q) => q.answers.length >= 5)).toBe(true);
      expect(game.pool).toHaveLength(RICH.length + LEAN.length - FAST_MONEY_QUESTION_COUNT);
      expect(game.pool.some((q) => game.fastMoneyQuestions.includes(q))).toBe(false);
    }
  });

  it('takes Fast Money questions in shuffled order', () => {
    const game = createGame(config(), MIXED, identity);
    expect(ids(game.fastMoneyQuestions)).toEqual(['r1', 'r2', 'r3', 'r4', 'r5']);
    expect(ids(game.pool)).toEqual(['m1', 'm2', 'm3', 'm4', 'r6', 'm5']);
  });

  it('fills Fast Money with smaller questions when there are not enough rich ones', () => {
    const game = createGame(config(), pack([...LEAN, RICH[0], RICH[1], question('m6', 4), question('m7', 3)]), identity);
    expect(ids(game.fastMoneyQuestions)).toEqual(['m1', 'm2', 'm3', 'r1', 'r2']);
    expect(ids(game.pool)).toEqual(['m4', 'm5', 'm6', 'm7']);
  });

  it('gives the rounds priority when the pack is small', () => {
    const classic = config();
    const seven = createGame(classic, pack([...RICH.slice(0, 5), ...LEAN.slice(0, 2)]), mulberry32(9));
    expect(seven.fastMoneyQuestions).toHaveLength(3);
    expect(seven.pool).toHaveLength(4);

    const four = createGame(classic, pack(RICH.slice(0, 4)), mulberry32(9));
    expect(four.fastMoneyQuestions).toEqual([]);
    expect(four.pool).toHaveLength(4);

    const two = createGame(classic, pack(RICH.slice(0, 2)), mulberry32(9));
    expect(two.fastMoneyQuestions).toEqual([]);
    expect(two.pool).toHaveLength(2);

    // 'target' mode plans for 6 rounds.
    const target = createGame(config({ mode: 'target' }), pack([...RICH, ...LEAN.slice(0, 3)]), mulberry32(9));
    expect(target.fastMoneyQuestions).toHaveLength(3);
    expect(target.pool).toHaveLength(6);
  });

  it('reserves nothing when Fast Money is off', () => {
    const game = createGame(config({ fastMoney: false }), MIXED, mulberry32(5));
    expect(game.fastMoneyQuestions).toEqual([]);
    expect(game.pool).toHaveLength(RICH.length + LEAN.length);
  });

  it('trims team names and falls back to Team N', () => {
    const named = createGame(config({ teamNames: ['  The Reyes ', 'Santos'] }), MIXED, identity);
    expect(named.teams).toEqual([
      { name: 'The Reyes', score: 0 },
      { name: 'Santos', score: 0 },
    ]);
    const blank = createGame(config({ teamNames: ['', '   '] }), MIXED, identity);
    expect(blank.teams.map((t) => t.name)).toEqual(['Team 1', 'Team 2']);
    const long = createGame(config({ teamNames: ['y'.repeat(50), 'B'] }), MIXED, identity);
    expect(long.teams[0].name).toBe('y'.repeat(MAX_TEAM_NAME));
  });

  it('sets the initial fields', () => {
    const cfg = config();
    const game = createGame(cfg, MIXED, mulberry32(1));
    expect(game).toMatchObject({
      version: 1,
      screen: 'title',
      round: null,
      roundsPlayed: 0,
      fastMoney: null,
      soundOn: true,
      fx: { id: 0, cues: [] },
    });
    expect(game.fx).toEqual({ id: 0, cues: [] });
    expect(game.config).toBe(cfg);
    expect(game.teams.map((t) => t.score)).toEqual([0, 0]);
  });

  it('does not mutate the pack', () => {
    const questions = Object.freeze([...MIXED.questions]) as Question[];
    const frozen = Object.freeze({ ...MIXED, questions });
    expect(() => createGame(config(), frozen, mulberry32(11))).not.toThrow();
    expect(frozen.questions).toEqual(MIXED.questions);
  });

  it('defaults to Math.random', () => {
    const mathRandom = vi.spyOn(Math, 'random').mockReturnValue(0.999999);
    const game = createGame(config({ fastMoney: false }), pack(LEAN.slice(0, 3)));
    expect(mathRandom).toHaveBeenCalled();
    expect(ids(game.pool)).toEqual(['m1', 'm2', 'm3']);
  });
});
