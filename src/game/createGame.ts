// OWNER: engine agent (PLAN.md §9, package A).
import { FAST_MONEY_QUESTION_COUNT, MAX_TEAM_NAME, MIN_ANSWERS, requiredQuestions } from './config';
import type { GameConfig, GameState, Question, QuestionPack, Team } from './types';

/** Fast Money matching works better with more survey answers to pick from. */
const FAST_MONEY_PREFERRED_ANSWERS = 5;

/**
 * Builds a fresh game on the 'title' screen. Randomness comes only from
 * `random` so tests can pass a seeded generator. Semantics: PLAN.md §5.1.
 */
export function createGame(config: GameConfig, pack: QuestionPack, random: () => number = Math.random): GameState {
  const shuffled = shuffle(
    pack.questions.filter((q) => q.answers.length >= MIN_ANSWERS),
    random,
  );
  // Rounds take priority: Fast Money only gets what the rounds leave over.
  const roundsNeeded = requiredQuestions({ ...config, fastMoney: false });
  const reserveCount = config.fastMoney
    ? Math.min(FAST_MONEY_QUESTION_COUNT, Math.max(0, shuffled.length - roundsNeeded))
    : 0;
  const { reserved, rest } = reserveFastMoney(shuffled, reserveCount);

  return {
    version: 1,
    config,
    teams: [team(config.teamNames[0], 1), team(config.teamNames[1], 2)],
    screen: 'title',
    round: null,
    roundsPlayed: 0,
    pool: rest,
    fastMoneyQuestions: reserved,
    fastMoney: null,
    soundOn: true,
    fx: { id: 0, cues: [] },
  };
}

function team(name: string, number: number): Team {
  return { name: name.trim().slice(0, MAX_TEAM_NAME) || `Team ${number}`, score: 0 };
}

/** Picks `count` questions, preferring ones with more answers, keeping shuffled order in both lists. */
function reserveFastMoney(shuffled: Question[], count: number): { reserved: Question[]; rest: Question[] } {
  const indices = shuffled.map((_, i) => i);
  const preferred = (i: number) => shuffled[i].answers.length >= FAST_MONEY_PREFERRED_ANSWERS;
  const picked = new Set(
    [...indices.filter(preferred), ...indices.filter((i) => !preferred(i))].slice(0, count),
  );
  return {
    reserved: shuffled.filter((_, i) => picked.has(i)),
    rest: shuffled.filter((_, i) => !picked.has(i)),
  };
}

/** Fisher-Yates on a copy. */
function shuffle<T>(items: T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(random() * (i + 1)));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
