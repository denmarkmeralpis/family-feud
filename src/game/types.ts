// Shared game contracts. Every module depends on these — change them only with
// a matching update to PLAN.md (§4 State model, §5 Actions).

export type TeamIndex = 0 | 1;
export type PlayerIndex = 0 | 1;

// ---------------------------------------------------------------------------
// Survey data
// ---------------------------------------------------------------------------

export interface Answer {
  text: string;
  /** Number of surveyed people (out of 100) who gave this answer. */
  points: number;
}

export interface Question {
  id: string;
  prompt: string;
  /** Sorted by points, highest first. 3–8 answers. */
  answers: Answer[];
}

export interface QuestionPack {
  id: string;
  name: string;
  description: string;
  builtIn: boolean;
  questions: Question[];
}

// ---------------------------------------------------------------------------
// Configuration (chosen on the setup screen, fixed for the game)
// ---------------------------------------------------------------------------

/** 'rounds' = fixed number of rounds; 'target' = first team to targetScore. */
export type GameMode = 'rounds' | 'target';

export interface GameConfig {
  teamNames: [string, string];
  mode: GameMode;
  /**
   * Point multiplier per round. In 'rounds' mode its length is the number of
   * rounds. In 'target' mode round n uses multipliers[min(n - 1, length - 1)].
   */
  multipliers: number[];
  /** Only used in 'target' mode. */
  targetScore: number;
  fastMoney: boolean;
  /** Points needed in Fast Money to win (classic: 200). */
  fastMoneyTarget: number;
  /** Timer seconds for player 1 and player 2 (classic: 20 and 25). */
  fastMoneySeconds: [number, number];
  packId: string;
  packName: string;
}

// ---------------------------------------------------------------------------
// Live game state
// ---------------------------------------------------------------------------

export interface Team {
  name: string;
  score: number;
}

/**
 * faceoff: one player per team buzzes in; host reveals/strikes, then picks control.
 * play:    controlling team guesses; 3 strikes moves to steal.
 * steal:   other team gets one guess.
 * done:    bank awarded (or not); host may reveal leftovers without scoring.
 */
export type RoundPhase = 'faceoff' | 'play' | 'steal' | 'done';

export interface Round {
  /** 1-based. */
  number: number;
  multiplier: number;
  question: Question;
  /** Same length as question.answers. */
  revealed: boolean[];
  questionVisible: boolean;
  /** 0–3. Only strikes in the play phase are counted here. */
  strikes: number;
  /** Points won so far this round, already multiplied. */
  bank: number;
  control: TeamIndex | null;
  phase: RoundPhase;
  /** Team that received the bank; null until awarded. */
  winner: TeamIndex | null;
  /** Points added to the winner's score when the bank was awarded. */
  awarded: number;
}

export interface FastMoneyEntry {
  /** What the player said, as typed by the host. */
  text: string;
  points: number;
  /** Index into question.answers the host matched it to; null = no match. */
  match: number | null;
  textShown: boolean;
  pointsShown: boolean;
}

/** Wall-clock countdown; running when startedAt !== null. */
export interface CountdownTimer {
  durationMs: number;
  /** Remaining time measured at startedAt (or right now, when paused). */
  remainingMs: number;
  startedAt: number | null;
}

export interface FastMoneyState {
  team: TeamIndex;
  questions: Question[];
  player: PlayerIndex;
  /** entries[player][questionIndex]; each array has questions.length items. */
  entries: [FastMoneyEntry[], FastMoneyEntry[]];
  /** Hide player 1's column on the board while player 2 plays. */
  hideFirst: boolean;
  timer: CountdownTimer;
  finished: boolean;
}

export type Screen = 'title' | 'round' | 'gameOver' | 'fastMoney';

/** Sound + animation cues. Played by whichever window owns audio (PLAN.md §7). */
export type Cue =
  | 'ding' // answer revealed
  | 'strike' // wrong answer / X
  | 'buzzer' // zero points, lost
  | 'fanfare' // bank awarded
  | 'roundStart'
  | 'win' // game or Fast Money won
  | 'duplicate' // Fast Money repeated answer
  | 'timeUp'
  | 'flip'; // Fast Money answer text shown

/**
 * One-shot effect. Views react when `id` changes (never on first mount).
 * `strikes` > 0 tells the board to flash that many big red X's.
 */
export interface Fx {
  id: number;
  cues: Cue[];
  strikes?: number;
}

export interface GameState {
  version: 1;
  config: GameConfig;
  teams: [Team, Team];
  screen: Screen;
  round: Round | null;
  /** Number of rounds started so far (== round.number while a round exists). */
  roundsPlayed: number;
  /** Unused questions for future rounds and swaps; index 0 is next. */
  pool: Question[];
  /** Reserved at game creation (5, or 0 when Fast Money is off). */
  fastMoneyQuestions: Question[];
  fastMoney: FastMoneyState | null;
  soundOn: boolean;
  fx: Fx;
}

// ---------------------------------------------------------------------------
// Actions — semantics are specified in PLAN.md §5
// ---------------------------------------------------------------------------

export type Action =
  | { type: 'START_ROUND' }
  | { type: 'EXTRA_ROUND' }
  | { type: 'SWAP_QUESTION' }
  | { type: 'TOGGLE_QUESTION' }
  | { type: 'REVEAL'; index: number }
  | { type: 'STRIKE' }
  | { type: 'SET_CONTROL'; team: TeamIndex }
  | { type: 'AWARD'; team: TeamIndex }
  | { type: 'ADJUST_SCORE'; team: TeamIndex; delta: number }
  | { type: 'RENAME_TEAM'; team: TeamIndex; name: string }
  | { type: 'END_GAME' }
  | { type: 'FM_START'; team: TeamIndex }
  | {
      type: 'FM_SET_ENTRY';
      player: PlayerIndex;
      q: number;
      text?: string;
      match?: number | null;
      points?: number;
    }
  | { type: 'FM_REVEAL'; player: PlayerIndex; q: number }
  | { type: 'FM_SET_PLAYER'; player: PlayerIndex }
  | { type: 'FM_HIDE_FIRST'; hide: boolean }
  | { type: 'FM_TIMER'; op: 'start' | 'pause' | 'reset'; now: number }
  | { type: 'FM_TIME_UP' }
  | { type: 'FM_DUPLICATE' }
  | { type: 'FM_FINISH' }
  | { type: 'FM_EXIT' }
  | { type: 'TOGGLE_SOUND' };

export type ActionType = Action['type'];
