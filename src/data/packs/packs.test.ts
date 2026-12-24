import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CONFIG,
  LENGTH_PRESETS,
  MAX_ANSWERS,
  MIN_ANSWERS,
  requiredQuestions,
} from '../../game/config';
import type { Question } from '../../game/types';
import { BUILT_IN_PACKS } from './index';

const MAX_ANSWER_LENGTH = 24;
const EXPECTED_SIZES: Record<string, number> = { classic: 40, office: 20, pinoy: 25 };

/** Questions needed by the longest preset with Fast Money on. */
const LONGEST_GAME = Math.max(
  ...LENGTH_PRESETS.map((preset) =>
    requiredQuestions({
      ...DEFAULT_CONFIG,
      mode: preset.mode,
      multipliers: preset.multipliers,
      targetScore: preset.targetScore,
      fastMoney: true,
    }),
  ),
);

const allQuestions = BUILT_IN_PACKS.flatMap((pack) => pack.questions);

/** Values that appear more than once, so a failure names the offenders. */
function duplicates(values: string[]): string[] {
  const seen = new Set<string>();
  const dupes = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) dupes.add(value);
    seen.add(value);
  }
  return [...dupes];
}

/** Runs a check on every question and collects "id: problem" lines. */
function problems(questions: Question[], check: (question: Question) => string | null): string[] {
  return questions.flatMap((question) => {
    const problem = check(question);
    return problem ? [`${question.id}: ${problem}`] : [];
  });
}

const sum = (question: Question) => question.answers.reduce((total, a) => total + a.points, 0);

describe('built-in packs', () => {
  it('lists classic first as the default pack', () => {
    expect(BUILT_IN_PACKS[0]?.id).toBe('classic');
    expect(BUILT_IN_PACKS[0]?.id).toBe(DEFAULT_CONFIG.packId);
    expect(BUILT_IN_PACKS[0]?.name).toBe(DEFAULT_CONFIG.packName);
  });

  it('has unique pack ids', () => {
    expect(duplicates(BUILT_IN_PACKS.map((pack) => pack.id))).toEqual([]);
  });

  it('has exactly the expected packs and sizes', () => {
    const sizes = Object.fromEntries(BUILT_IN_PACKS.map((pack) => [pack.id, pack.questions.length]));
    expect(sizes).toEqual(EXPECTED_SIZES);
  });

  it('marks every pack as built in, with a name and description', () => {
    for (const pack of BUILT_IN_PACKS) {
      expect(pack.builtIn).toBe(true);
      expect(pack.name.trim()).not.toBe('');
      expect(pack.description.trim()).not.toBe('');
    }
  });

  it('has enough questions in every pack for the longest preset plus Fast Money', () => {
    expect(LONGEST_GAME).toBeGreaterThan(0);
    for (const pack of BUILT_IN_PACKS) {
      expect(pack.questions.length, pack.id).toBeGreaterThanOrEqual(LONGEST_GAME);
    }
  });

  it('has question ids unique across all packs', () => {
    expect(duplicates(allQuestions.map((question) => question.id))).toEqual([]);
  });

  it('has prompts unique across all packs, ignoring case', () => {
    const prompts = allQuestions.map((question) => question.prompt.trim().toLowerCase());
    expect(duplicates(prompts)).toEqual([]);
    expect(problems(allQuestions, (q) => (q.prompt.trim() ? null : 'empty prompt'))).toEqual([]);
  });
});

describe.each(BUILT_IN_PACKS.map((pack) => [pack.id, pack] as const))('%s pack', (_id, pack) => {
  const { questions } = pack;

  it(`has ${MIN_ANSWERS}–${MAX_ANSWERS} answers per question`, () => {
    const count = (q: Question) => q.answers.length;
    expect(
      problems(questions, (q) =>
        count(q) < MIN_ANSWERS || count(q) > MAX_ANSWERS ? `${count(q)} answers` : null,
      ),
    ).toEqual([]);
  });

  it(`has trimmed, non-empty answer text of ${MAX_ANSWER_LENGTH} characters or less`, () => {
    expect(
      problems(questions, (q) => {
        const bad = q.answers.filter(
          (a) => !a.text.trim() || a.text !== a.text.trim() || a.text.length > MAX_ANSWER_LENGTH,
        );
        return bad.length ? `bad text ${JSON.stringify(bad.map((a) => a.text))}` : null;
      }),
    ).toEqual([]);
  });

  it('has integer points from 1 to 100', () => {
    expect(
      problems(questions, (q) => {
        const bad = q.answers.filter((a) => !Number.isInteger(a.points) || a.points < 1 || a.points > 100);
        return bad.length ? `bad points ${JSON.stringify(bad)}` : null;
      }),
    ).toEqual([]);
  });

  it('sorts answers by points, highest first', () => {
    expect(
      problems(questions, (q) =>
        q.answers.some((a, i) => i > 0 && a.points > q.answers[i - 1].points) ? 'not sorted' : null,
      ),
    ).toEqual([]);
  });

  it('has a points total of 100 or less', () => {
    expect(problems(questions, (q) => (sum(q) > 100 ? `total ${sum(q)}` : null))).toEqual([]);
  });

  it('has no duplicate answers within a question', () => {
    expect(
      problems(questions, (q) => {
        const dupes = duplicates(q.answers.map((a) => a.text.trim().toLowerCase()));
        return dupes.length ? `duplicate ${JSON.stringify(dupes)}` : null;
      }),
    ).toEqual([]);
  });

  // House style for built-in content (looser rules apply to user packs).
  it('follows the built-in style: 4–8 answers and a total of at least 70', () => {
    expect(
      problems(questions, (q) => {
        if (q.answers.length < 4) return `${q.answers.length} answers`;
        if (sum(q) < 70) return `total ${sum(q)}`;
        return null;
      }),
    ).toEqual([]);
  });
});
