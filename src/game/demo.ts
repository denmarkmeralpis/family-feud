// Hand-built states for every screen, used by `#/board?demo=<kind>` and the
// screenshot tooling. Independent of the reducer so UI work can start first.
import { DEFAULT_CONFIG } from './config';
import type { FastMoneyEntry, GameState, Question, Round } from './types';

export const DEMO_KINDS = [
  'title',
  'faceoff',
  'play',
  'steal',
  'done',
  'gameOver',
  'fastMoney',
  'fastMoneyWin',
] as const;
export type DemoKind = (typeof DEMO_KINDS)[number];

const QUESTIONS: Question[] = [
  {
    id: 'demo-1',
    prompt: 'Name something people do right after their alarm goes off',
    answers: [
      { text: 'Hit snooze', points: 34 },
      { text: 'Check phone', points: 22 },
      { text: 'Go to the bathroom', points: 13 },
      { text: 'Stretch', points: 9 },
      { text: 'Brush teeth', points: 7 },
      { text: 'Make coffee', points: 5 },
      { text: 'Pray', points: 3 },
    ],
  },
  {
    id: 'demo-2',
    prompt: 'Name a food people eat at the movies',
    answers: [
      { text: 'Popcorn', points: 61 },
      { text: 'Candy', points: 14 },
      { text: 'Nachos', points: 9 },
      { text: 'Hot dog', points: 6 },
      { text: 'Pizza', points: 4 },
    ],
  },
  {
    id: 'demo-3',
    prompt: 'Name something you take to the beach',
    answers: [
      { text: 'Towel', points: 30 },
      { text: 'Sunscreen', points: 25 },
      { text: 'Umbrella', points: 14 },
      { text: 'Cooler', points: 10 },
      { text: 'Swimsuit', points: 8 },
      { text: 'Ball', points: 4 },
    ],
  },
  {
    id: 'demo-4',
    prompt: 'Name a reason you might be late for work',
    answers: [
      { text: 'Traffic', points: 48 },
      { text: 'Overslept', points: 27 },
      { text: 'Car trouble', points: 11 },
      { text: 'Kids', points: 6 },
    ],
  },
  {
    id: 'demo-5',
    prompt: 'Name a color of the rainbow',
    answers: [
      { text: 'Red', points: 31 },
      { text: 'Blue', points: 22 },
      { text: 'Green', points: 18 },
      { text: 'Yellow', points: 15 },
      { text: 'Orange', points: 8 },
      { text: 'Purple', points: 5 },
    ],
  },
];

function baseState(): GameState {
  return {
    version: 1,
    config: { ...DEFAULT_CONFIG, teamNames: ['The Santos', 'The Reyes'] },
    teams: [
      { name: 'The Santos', score: 0 },
      { name: 'The Reyes', score: 0 },
    ],
    screen: 'title',
    round: null,
    roundsPlayed: 0,
    pool: QUESTIONS.slice(1),
    fastMoneyQuestions: QUESTIONS,
    fastMoney: null,
    soundOn: true,
    fx: { id: 0, cues: [] },
  };
}

function round(patch: Partial<Round>): Round {
  const question = QUESTIONS[0];
  return {
    number: 2,
    multiplier: 1,
    question,
    revealed: question.answers.map(() => false),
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

function entry(text: string, points: number, match: number | null, shown = true): FastMoneyEntry {
  return { text, points, match, textShown: shown, pointsShown: shown };
}

export function demoState(kind: DemoKind): GameState {
  const s = baseState();
  const revealed = (...indexes: number[]) => QUESTIONS[0].answers.map((_, i) => indexes.includes(i));

  switch (kind) {
    case 'title':
      return s;
    case 'faceoff':
      return {
        ...s,
        screen: 'round',
        roundsPlayed: 2,
        teams: [{ ...s.teams[0], score: 74 }, { ...s.teams[1], score: 58 }],
        round: round({ revealed: revealed(1), bank: 22 }),
      };
    case 'play':
      return {
        ...s,
        screen: 'round',
        roundsPlayed: 2,
        teams: [{ ...s.teams[0], score: 74 }, { ...s.teams[1], score: 58 }],
        round: round({ revealed: revealed(0, 1, 4), bank: 63, strikes: 2, control: 0, phase: 'play' }),
      };
    case 'steal':
      return {
        ...s,
        screen: 'round',
        roundsPlayed: 2,
        teams: [{ ...s.teams[0], score: 74 }, { ...s.teams[1], score: 58 }],
        round: round({ revealed: revealed(0, 1, 4), bank: 63, strikes: 3, control: 0, phase: 'steal' }),
      };
    case 'done':
      return {
        ...s,
        screen: 'round',
        roundsPlayed: 2,
        teams: [{ ...s.teams[0], score: 74 }, { ...s.teams[1], score: 134 }],
        round: round({
          revealed: revealed(0, 1, 2, 4, 5),
          bank: 76,
          strikes: 3,
          control: 0,
          phase: 'done',
          winner: 1,
          awarded: 76,
        }),
      };
    case 'gameOver':
      return {
        ...s,
        screen: 'gameOver',
        roundsPlayed: 4,
        teams: [{ ...s.teams[0], score: 212 }, { ...s.teams[1], score: 347 }],
        round: null,
      };
    case 'fastMoney':
    case 'fastMoneyWin': {
      const win = kind === 'fastMoneyWin';
      return {
        ...s,
        screen: 'fastMoney',
        roundsPlayed: 4,
        teams: [{ ...s.teams[0], score: 212 }, { ...s.teams[1], score: 347 }],
        fastMoney: {
          team: 1,
          questions: QUESTIONS,
          player: 1,
          entries: [
            [
              entry('Snooze', 34, 0),
              entry('Popcorn', 61, 0),
              entry('Sunscreen', 25, 1),
              entry('Kids', 6, 3),
              entry('Pink', 0, null),
            ],
            win
              ? [
                  entry('Phone', 22, 1),
                  entry('Nachos', 9, 2),
                  entry('Towel', 30, 0),
                  entry('Traffic', 48, 0),
                  entry('Blue', 22, 1),
                ]
              : [
                  entry('Phone', 22, 1),
                  entry('Candy', 14, 1, false),
                  entry('', 0, null, false),
                  entry('', 0, null, false),
                  entry('', 0, null, false),
                ],
          ],
          hideFirst: !win,
          timer: { durationMs: 25_000, remainingMs: win ? 0 : 17_000, startedAt: null },
          finished: win,
        },
      };
    }
  }
}
