import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Question, QuestionPack } from '../game/types';
import {
  PACKS_STORAGE_KEY,
  allPacks,
  blankPack,
  duplicatePack,
  loadCustomPacks,
  newId,
  packFileName,
  packToJson,
  parsePackJson,
  playablePack,
  playableQuestionCount,
  questionIssues,
  saveCustomPacks,
} from './packStorage';
import { BUILT_IN_PACKS } from './packs';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  clear() {
    this.map.clear();
  }
  getItem(key: string) {
    return this.map.get(key) ?? null;
  }
  key(index: number) {
    return [...this.map.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
  setItem(key: string, value: string) {
    this.map.set(key, String(value));
  }
}

function setStorage(value: unknown) {
  Object.defineProperty(globalThis, 'localStorage', { value, configurable: true, writable: true });
}

function question(prompt: string, ...answers: [string, number][]): Question {
  return { id: newId('q'), prompt, answers: answers.map(([text, points]) => ({ text, points })) };
}

const good = () => question('Name a fruit', ['Apple', 40], ['Banana', 30], ['Mango', 20]);

function pack(questions: Question[]): QuestionPack {
  return { id: newId('pack'), name: 'Test pack', description: 'desc', builtIn: false, questions };
}

let store: MemoryStorage;
beforeEach(() => {
  store = new MemoryStorage();
  setStorage(store);
});
afterEach(() => {
  setStorage(undefined);
});

describe('storage', () => {
  it('round-trips custom packs and skips built-in ones', () => {
    const custom = pack([good()]);
    expect(saveCustomPacks([custom, { ...pack([]), builtIn: true }])).toBe(true);
    expect(loadCustomPacks()).toEqual([custom]);
  });

  it('returns [] for missing, corrupt or wrongly shaped data', () => {
    expect(loadCustomPacks()).toEqual([]);
    store.setItem(PACKS_STORAGE_KEY, '{not json');
    expect(loadCustomPacks()).toEqual([]);
    store.setItem(PACKS_STORAGE_KEY, JSON.stringify({ packs: [] }));
    expect(loadCustomPacks()).toEqual([]);
  });

  it('drops invalid entries but keeps work-in-progress questions', () => {
    store.setItem(
      PACKS_STORAGE_KEY,
      JSON.stringify([
        null,
        { id: 'x', name: 5, questions: [] },
        {
          id: 'mine',
          name: 'Mine',
          questions: [
            { id: 'q1', prompt: '', answers: [{ text: '', points: null }, 'bad'] },
            { prompt: 'no answers array' },
          ],
        },
      ]),
    );
    const packs = loadCustomPacks();
    expect(packs).toHaveLength(1);
    expect(packs[0]).toMatchObject({ id: 'mine', name: 'Mine', description: '', builtIn: false });
    expect(packs[0].questions).toEqual([{ id: 'q1', prompt: '', answers: [{ text: '', points: 0 }] }]);
  });

  it('re-ids duplicate pack and question ids', () => {
    const q = { id: 'same', prompt: 'P', answers: [] };
    store.setItem(
      PACKS_STORAGE_KEY,
      JSON.stringify([
        { id: 'p', name: 'A', questions: [q, q] },
        { id: 'p', name: 'B', questions: [] },
      ]),
    );
    const [a, b] = loadCustomPacks();
    expect(a.id).not.toBe(b.id);
    expect(a.questions[0].id).not.toBe(a.questions[1].id);
  });

  it('never throws when storage is missing or blocked', () => {
    setStorage(undefined);
    expect(loadCustomPacks()).toEqual([]);
    expect(saveCustomPacks([pack([])])).toBe(false);

    const blocked = {
      getItem() {
        throw new Error('SecurityError');
      },
      setItem() {
        throw new Error('QuotaExceededError');
      },
    };
    setStorage(blocked);
    expect(loadCustomPacks()).toEqual([]);
    expect(saveCustomPacks([pack([])])).toBe(false);

    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('SecurityError');
      },
    });
    expect(loadCustomPacks()).toEqual([]);
    expect(saveCustomPacks([])).toBe(false);
  });

  it('allPacks lists built-in packs first', () => {
    const custom = pack([good()]);
    saveCustomPacks([custom]);
    const ids = allPacks().map((p) => p.id);
    expect(ids).toEqual([...BUILT_IN_PACKS.map((p) => p.id), custom.id]);
  });
});

describe('newId', () => {
  it('is prefixed and unique', () => {
    const ids = new Set(Array.from({ length: 500 }, () => newId('q')));
    expect(ids.size).toBe(500);
    for (const id of ids) expect(id.startsWith('q-')).toBe(true);
  });
});

describe('questionIssues', () => {
  it('accepts a good question', () => {
    expect(questionIssues(good())).toMatchObject({ errors: [], warnings: [] });
  });

  it('requires a prompt and at least 3 answers', () => {
    const issues = questionIssues(question('  ', ['A', 50], ['B', 20]));
    expect(issues.promptInvalid).toBe(true);
    expect(issues.errors).toHaveLength(2);
    expect(issues.errors.join(' ')).toMatch(/at least 3 answers/);
  });

  it('rejects more than 8 answers', () => {
    const answers = Array.from({ length: 9 }, (_, i): [string, number] => [`A${i}`, 9 - i]);
    expect(questionIssues(question('P', ...answers)).errors.join(' ')).toMatch(/At most 8/);
  });

  it('flags blank text and bad points per answer', () => {
    const issues = questionIssues(question('P', ['', 40], ['B', 0], ['C', 2.5], ['D', 101], ['E', 5]));
    expect(issues.answers).toEqual([
      { text: true, points: false },
      { text: false, points: true },
      { text: false, points: true },
      { text: false, points: true },
      { text: false, points: false },
    ]);
    expect(issues.errors).toEqual([
      'Answer 1 needs text.',
      'Answers 2, 3 and 4 need whole-number points from 1 to 100.',
    ]);
  });

  it('warns (but does not error) on a total over 100, bad order, duplicates and long text', () => {
    const issues = questionIssues(
      question('P', ['Apple', 30], ['A very long answer text here', 60], ['apple', 20]),
    );
    expect(issues.errors).toEqual([]);
    const text = issues.warnings.join(' ');
    expect(text).toMatch(/add up to 110/);
    expect(text).toMatch(/points order/);
    expect(text).toMatch(/Duplicate answer: apple/);
    expect(text).toMatch(/Answer 2 is over 24 characters/);
  });
});

describe('playable questions', () => {
  it('counts only questions without errors', () => {
    const p = pack([good(), question('', ['A', 1], ['B', 1], ['C', 1]), question('Two', ['A', 1], ['B', 1]), good()]);
    expect(playableQuestionCount(p)).toBe(2);
  });

  it('built-in packs are fully playable', () => {
    for (const p of BUILT_IN_PACKS) expect(playableQuestionCount(p)).toBe(p.questions.length);
  });

  it('playablePack filters, trims and sorts', () => {
    const p = pack([question('  Name a pet ', [' Cat ', 20], ['Dog', 50], ['Fish', 10]), question('', ['A', 1])]);
    const game = playablePack(p);
    expect(game.questions).toHaveLength(1);
    expect(game.questions[0].prompt).toBe('Name a pet');
    expect(game.questions[0].answers).toEqual([
      { text: 'Dog', points: 50 },
      { text: 'Cat', points: 20 },
      { text: 'Fish', points: 10 },
    ]);
  });
});

describe('parsePackJson', () => {
  const valid = {
    id: 'ignored',
    name: ' Office Party ',
    description: 'Work jokes',
    builtIn: true,
    questions: [
      {
        id: 'q-old',
        prompt: 'Name something in a break room',
        answers: [
          { text: 'Fridge', points: 20 },
          { text: 'Coffee maker', points: 45 },
          { text: 'Microwave', points: 30 },
        ],
      },
    ],
  };

  it('imports a valid pack with fresh ids, builtIn false and sorted answers', () => {
    const result = parsePackJson(JSON.stringify(valid));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { pack: p } = result;
    expect(p.id).not.toBe('ignored');
    expect(p.id.startsWith('pack-')).toBe(true);
    expect(p.builtIn).toBe(false);
    expect(p.name).toBe('Office Party');
    expect(p.questions[0].id).not.toBe('q-old');
    expect(p.questions[0].answers.map((a) => a.points)).toEqual([45, 30, 20]);
  });

  it('makes description optional', () => {
    const result = parsePackJson(JSON.stringify({ ...valid, description: undefined }));
    expect(result.ok && result.pack.description).toBe('');
  });

  it('round-trips through packToJson', () => {
    const original = pack([good(), question('Name a color', ['Red', 30], ['Blue', 25], ['Green', 10])]);
    const json = packToJson(original);
    expect(json).not.toContain(original.id);
    const result = parsePackJson(json);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.pack.name).toBe(original.name);
    expect(result.pack.description).toBe(original.description);
    expect(result.pack.questions.map(({ prompt, answers }) => ({ prompt, answers }))).toEqual(
      original.questions.map(({ prompt, answers }) => ({ prompt, answers })),
    );
  });

  it.each([
    ['not json', /valid JSON/],
    ['[]', /JSON object/],
    ['{"questions": []}', /"name"/],
    ['{"name": "X", "description": 4, "questions": [{}]}', /"description"/],
    ['{"name": "X"}', /"questions" must be an array/],
    ['{"name": "X", "questions": []}', /no questions/],
    ['{"name": "X", "questions": [5]}', /Question 1 must be an object/],
    ['{"name": "X", "questions": [{"prompt": 1, "answers": []}]}', /Question 1: "prompt"/],
    ['{"name": "X", "questions": [{"prompt": "P"}]}', /Question 1: "answers"/],
    ['{"name": "X", "questions": [{"prompt": "P", "answers": [{"text": "A"}]}]}', /Question 1, answer 1: "points"/],
    ['{"name": "X", "questions": [{"prompt": "P", "answers": [{"text": 3, "points": 1}]}]}', /answer 1: "text"/],
  ])('rejects %s', (input, message) => {
    const result = parsePackJson(input);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(message);
  });

  it('rejects more than 8 answers', () => {
    const answers = Array.from({ length: 9 }, (_, i) => ({ text: `A${i}`, points: 5 }));
    const result = parsePackJson(JSON.stringify({ name: 'X', questions: [{ prompt: 'P', answers }] }));
    expect(result.ok).toBe(false);
  });
});

describe('helpers', () => {
  it('duplicatePack makes an editable deep copy with fresh ids', () => {
    const source = { ...pack([good()]), builtIn: true };
    const copy = duplicatePack(source);
    expect(copy.builtIn).toBe(false);
    expect(copy.id).not.toBe(source.id);
    expect(copy.name).toBe('Test pack (copy)');
    expect(copy.questions[0].id).not.toBe(source.questions[0].id);
    copy.questions[0].answers[0].text = 'Changed';
    expect(source.questions[0].answers[0].text).toBe('Apple');
  });

  it('blankPack starts with one blank question', () => {
    const p = blankPack();
    expect(p.builtIn).toBe(false);
    expect(p.questions).toHaveLength(1);
    expect(p.questions[0].answers).toHaveLength(3);
  });

  it('packFileName slugs the name', () => {
    expect(packFileName({ ...pack([]), name: 'Office Party! Café' })).toBe('office-party-cafe.json');
    expect(packFileName({ ...pack([]), name: '!!!' })).toBe('question-pack.json');
  });
});
