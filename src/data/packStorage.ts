// OWNER: setup/editor agent (PLAN.md §9, package E).
import { MAX_ANSWERS, MIN_ANSWERS } from '../game/config';
import type { Answer, Question, QuestionPack } from '../game/types';
import { BUILT_IN_PACKS } from './packs';

export const PACKS_STORAGE_KEY = 'ff.packs.v1';

export const MIN_POINTS = 1;
export const MAX_POINTS = 100;
/** Board tiles fit about this many characters before the text shrinks. */
export const LONG_ANSWER_CHARS = 24;
const MAX_IMPORT_QUESTIONS = 1000;

// ---------------------------------------------------------------------------
// Storage
// ---------------------------------------------------------------------------

/** localStorage, or null when it's missing or blocked (accessing it can throw). */
function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** Custom (user-made) packs from localStorage. Never throws. */
export function loadCustomPacks(): QuestionPack[] {
  try {
    const raw = storage()?.getItem(PACKS_STORAGE_KEY);
    if (!raw) return [];
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    const seen = new Set(BUILT_IN_PACKS.map((p) => p.id));
    const packs: QuestionPack[] = [];
    for (const item of data) {
      const pack = reviveStoredPack(item);
      if (!pack) continue;
      if (seen.has(pack.id)) pack.id = newId('pack');
      seen.add(pack.id);
      packs.push(pack);
    }
    return packs;
  } catch {
    return [];
  }
}

/** Persists custom packs (built-in ones are skipped). Returns false when storage failed. Never throws. */
export function saveCustomPacks(packs: QuestionPack[]): boolean {
  try {
    const store = storage();
    if (!store) return false;
    store.setItem(PACKS_STORAGE_KEY, JSON.stringify(packs.filter((p) => !p.builtIn)));
    return true;
  } catch {
    return false;
  }
}

/** Built-in packs followed by custom packs. */
export function allPacks(): QuestionPack[] {
  return [...BUILT_IN_PACKS, ...loadCustomPacks()];
}

// Stored packs may hold work in progress (blank answers, 0 points), so only
// shape and types are checked here; content rules live in questionIssues.
function reviveStoredPack(value: unknown): QuestionPack | null {
  if (!isRecord(value) || typeof value.id !== 'string' || !value.id) return null;
  if (typeof value.name !== 'string' || !Array.isArray(value.questions)) return null;
  const ids = new Set<string>();
  const questions: Question[] = [];
  for (const q of value.questions) {
    if (!isRecord(q) || typeof q.prompt !== 'string' || !Array.isArray(q.answers)) continue;
    const answers: Answer[] = [];
    for (const a of q.answers) {
      if (!isRecord(a) || typeof a.text !== 'string') continue;
      answers.push({ text: a.text, points: typeof a.points === 'number' && Number.isFinite(a.points) ? a.points : 0 });
    }
    let id = typeof q.id === 'string' && q.id ? q.id : newId('q');
    if (ids.has(id)) id = newId('q');
    ids.add(id);
    questions.push({ id, prompt: q.prompt, answers: answers.slice(0, MAX_ANSWERS) });
  }
  return {
    id: value.id,
    name: value.name,
    description: typeof value.description === 'string' ? value.description : '',
    builtIn: false,
    questions,
  };
}

// ---------------------------------------------------------------------------
// Ids and factories
// ---------------------------------------------------------------------------

let idCounter = 0;

/** Unique-enough id for packs and questions, e.g. "pack-lq3k9x-a1b2c3". */
export function newId(prefix: string): string {
  idCounter = (idCounter + 1) % 1296;
  const rand = Math.random().toString(36).slice(2, 8).padEnd(6, '0');
  return `${prefix}-${Date.now().toString(36)}${idCounter.toString(36).padStart(2, '0')}-${rand}`;
}

export function blankQuestion(): Question {
  return {
    id: newId('q'),
    prompt: '',
    answers: Array.from({ length: MIN_ANSWERS }, () => ({ text: '', points: 0 })),
  };
}

export function blankPack(name = 'Untitled pack'): QuestionPack {
  return { id: newId('pack'), name, description: '', builtIn: false, questions: [blankQuestion()] };
}

/** Editable copy of any pack with fresh ids. */
export function duplicatePack(pack: QuestionPack): QuestionPack {
  return {
    id: newId('pack'),
    name: `${pack.name} (copy)`,
    description: pack.description,
    builtIn: false,
    questions: pack.questions.map((q) => ({
      id: newId('q'),
      prompt: q.prompt,
      answers: q.answers.map((a) => ({ ...a })),
    })),
  };
}

/** Highest points first; ties keep their order. */
export function sortAnswers(answers: Answer[]): Answer[] {
  return [...answers].sort((a, b) => b.points - a.points);
}

// ---------------------------------------------------------------------------
// Validation (PLAN.md §8.3)
// ---------------------------------------------------------------------------

export interface QuestionIssues {
  /** Problems that keep the question out of a game. */
  errors: string[];
  /** Allowed, but worth a look. */
  warnings: string[];
  promptInvalid: boolean;
  /** Per answer, for highlighting inputs. */
  answers: { text: boolean; points: boolean }[];
}

export function isValidPoints(points: number): boolean {
  return Number.isInteger(points) && points >= MIN_POINTS && points <= MAX_POINTS;
}

function listNumbers(indexes: number[]): string {
  const nums = indexes.map((i) => i + 1);
  if (nums.length === 1) return `Answer ${nums[0]}`;
  return `Answers ${nums.slice(0, -1).join(', ')} and ${nums[nums.length - 1]}`;
}

export function questionIssues(question: Question): QuestionIssues {
  const errors: string[] = [];
  const warnings: string[] = [];
  const promptInvalid = !question.prompt.trim();
  const answers = question.answers.map((a) => ({ text: !a.text.trim(), points: !isValidPoints(a.points) }));

  if (promptInvalid) errors.push('Write the question.');
  const count = question.answers.length;
  if (count < MIN_ANSWERS) errors.push(`Needs at least ${MIN_ANSWERS} answers (has ${count}).`);
  if (count > MAX_ANSWERS) errors.push(`At most ${MAX_ANSWERS} answers (has ${count}).`);

  const blank = answers.flatMap((a, i) => (a.text ? [i] : []));
  if (blank.length) errors.push(`${listNumbers(blank)} ${blank.length === 1 ? 'needs' : 'need'} text.`);
  const badPoints = answers.flatMap((a, i) => (a.points ? [i] : []));
  if (badPoints.length) {
    errors.push(
      `${listNumbers(badPoints)} ${badPoints.length === 1 ? 'needs' : 'need'} whole-number points from ${MIN_POINTS} to ${MAX_POINTS}.`,
    );
  }

  const total = question.answers.reduce((sum, a) => sum + (Number.isFinite(a.points) ? a.points : 0), 0);
  if (total > 100) warnings.push(`Points add up to ${total}. A survey of 100 people usually totals 100 or less.`);

  const sorted = question.answers.every((a, i) => i === 0 || question.answers[i - 1].points >= a.points);
  if (!sorted) warnings.push('Answers aren’t in points order. They’ll be sorted when the game starts.');

  const seen = new Set<string>();
  const dupes = new Set<string>();
  for (const a of question.answers) {
    const key = a.text.trim().toLowerCase();
    if (!key) continue;
    if (seen.has(key)) dupes.add(a.text.trim());
    seen.add(key);
  }
  if (dupes.size) warnings.push(`Duplicate answer: ${[...dupes].join(', ')}.`);

  const long = question.answers.flatMap((a, i) => (a.text.trim().length > LONG_ANSWER_CHARS ? [i] : []));
  if (long.length) {
    warnings.push(
      `${listNumbers(long)} ${long.length === 1 ? 'is' : 'are'} over ${LONG_ANSWER_CHARS} characters and will shrink on the board.`,
    );
  }

  return { errors, warnings, promptInvalid, answers };
}

export function isQuestionPlayable(question: Question): boolean {
  return questionIssues(question).errors.length === 0;
}

/** Questions that can be used in a game (no validation errors). */
export function playableQuestionCount(pack: QuestionPack): number {
  return pack.questions.filter(isQuestionPlayable).length;
}

/** The pack as a game should see it: playable questions only, trimmed, answers sorted. */
export function playablePack(pack: QuestionPack): QuestionPack {
  return {
    ...pack,
    questions: pack.questions.filter(isQuestionPlayable).map((q) => ({
      id: q.id,
      prompt: q.prompt.trim(),
      answers: sortAnswers(q.answers.map((a) => ({ text: a.text.trim(), points: a.points }))),
    })),
  };
}

// ---------------------------------------------------------------------------
// JSON import / export (format: PLAN.md §8.3)
// ---------------------------------------------------------------------------

export type ParsePackResult = { ok: true; pack: QuestionPack } | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Validates an imported pack and returns a new custom pack with fresh ids. */
export function parsePackJson(text: string): ParsePackResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: 'This file isn’t valid JSON.' };
  }
  const fail = (error: string): ParsePackResult => ({ ok: false, error });

  if (!isRecord(data)) return fail('Expected a JSON object with "name" and "questions".');
  if (typeof data.name !== 'string' || !data.name.trim()) return fail('"name" must be a non-empty string.');
  if (data.description !== undefined && typeof data.description !== 'string') {
    return fail('"description" must be a string.');
  }
  if (!Array.isArray(data.questions)) return fail('"questions" must be an array.');
  if (data.questions.length === 0) return fail('The pack has no questions.');
  if (data.questions.length > MAX_IMPORT_QUESTIONS) {
    return fail(`Too many questions (${data.questions.length}). The limit is ${MAX_IMPORT_QUESTIONS}.`);
  }

  const questions: Question[] = [];
  for (const [qi, q] of data.questions.entries()) {
    const where = `Question ${qi + 1}`;
    if (!isRecord(q)) return fail(`${where} must be an object.`);
    if (typeof q.prompt !== 'string') return fail(`${where}: "prompt" must be a string.`);
    if (!Array.isArray(q.answers)) return fail(`${where}: "answers" must be an array.`);
    if (q.answers.length > MAX_ANSWERS) {
      return fail(`${where} has ${q.answers.length} answers. The board fits at most ${MAX_ANSWERS}.`);
    }
    const answers: Answer[] = [];
    for (const [ai, a] of q.answers.entries()) {
      const at = `${where}, answer ${ai + 1}`;
      if (!isRecord(a)) return fail(`${at} must be an object.`);
      if (typeof a.text !== 'string') return fail(`${at}: "text" must be a string.`);
      if (typeof a.points !== 'number' || !Number.isFinite(a.points)) return fail(`${at}: "points" must be a number.`);
      answers.push({ text: a.text.trim(), points: a.points });
    }
    questions.push({ id: newId('q'), prompt: q.prompt.trim(), answers: sortAnswers(answers) });
  }

  return {
    ok: true,
    pack: {
      id: newId('pack'),
      name: data.name.trim(),
      description: typeof data.description === 'string' ? data.description.trim() : '',
      builtIn: false,
      questions,
    },
  };
}

/** Pretty-printed export without ids or the builtIn flag. */
export function packToJson(pack: QuestionPack): string {
  const doc = {
    name: pack.name,
    description: pack.description,
    questions: pack.questions.map((q) => ({
      prompt: q.prompt,
      answers: q.answers.map((a) => ({ text: a.text, points: a.points })),
    })),
  };
  return JSON.stringify(doc, null, 2) + '\n';
}

/** "Office Party!" -> "office-party.json" */
export function packFileName(pack: QuestionPack): string {
  const slug = pack.name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${slug || 'question-pack'}.json`;
}
