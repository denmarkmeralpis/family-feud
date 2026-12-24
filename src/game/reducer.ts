// OWNER: engine agent (PLAN.md §9, package A). Pure — no Date.now(), no Math.random().
import { MAX_TEAM_NAME } from './config';
import {
  allRevealed,
  canStartRound,
  canSwapQuestion,
  fmWon,
  isTimerRunning,
  multiplierFor,
  otherTeam,
  timerRemaining,
} from './selectors';
import type {
  Action,
  CountdownTimer,
  Cue,
  FastMoneyEntry,
  FastMoneyState,
  Fx,
  GameConfig,
  GameState,
  PlayerIndex,
  Round,
  Team,
  TeamIndex,
} from './types';

const STRIKES_TO_STEAL = 3;

/**
 * Applies one host action. Must return the SAME object reference for no-op /
 * invalid actions (the host uses this to skip undo history). Semantics: PLAN.md §5.
 */
export function gameReducer(state: GameState, action: Action): GameState {
  switch (action.type) {
    case 'START_ROUND':
      return canStartRound(state) ? startRound(state) : state;

    case 'EXTRA_ROUND': {
      if (state.screen !== 'gameOver' || state.pool.length === 0) return state;
      if (state.config.mode !== 'rounds') return startRound(state);
      // Truncate to rounds actually played so an extra round after ending early
      // finishes the game again instead of reviving the unplayed ones.
      const { multipliers } = state.config;
      const played = multipliers.slice(0, state.roundsPlayed);
      const config = { ...state.config, multipliers: [...played, multipliers.at(-1) ?? 1] };
      return startRound({ ...state, config });
    }

    case 'SWAP_QUESTION': {
      const round = state.round;
      if (!round || !canSwapQuestion(state)) return state;
      const [question, ...pool] = state.pool;
      const revealed = question.answers.map(() => false);
      return { ...withRound(state, round, { question, revealed, questionVisible: false, bank: 0 }), pool };
    }

    case 'TOGGLE_QUESTION': {
      const round = roundOnScreen(state);
      return round ? withRound(state, round, { questionVisible: !round.questionVisible }) : state;
    }

    case 'REVEAL': {
      const round = roundOnScreen(state);
      return round ? reveal(state, round, action.index) : state;
    }

    case 'STRIKE': {
      const round = roundOnScreen(state);
      return round ? strike(state, round) : state;
    }

    case 'SET_CONTROL': {
      const round = roundOnScreen(state);
      if (!round || (round.phase !== 'faceoff' && round.phase !== 'play')) return state;
      if (round.phase === 'play' && round.control === action.team) return state;
      return withRound(state, round, { control: action.team, phase: 'play' });
    }

    case 'AWARD': {
      const round = roundOnScreen(state);
      if (!round || round.phase === 'done') return state;
      return withFx(award(state, round, action.team), ['fanfare']);
    }

    case 'ADJUST_SCORE': {
      const team = state.teams[action.team];
      if (!team || !Number.isFinite(action.delta)) return state;
      const score = Math.max(0, team.score + action.delta);
      return score === team.score ? state : withTeam(state, action.team, { score });
    }

    case 'RENAME_TEAM': {
      const team = state.teams[action.team];
      const name = action.name.slice(0, MAX_TEAM_NAME);
      return !team || name === team.name ? state : withTeam(state, action.team, { name });
    }

    case 'END_GAME':
      if (state.screen !== 'title' && state.screen !== 'round') return state;
      return withFx({ ...state, screen: 'gameOver' }, ['win']);

    case 'FM_START': {
      const questions = state.fastMoneyQuestions;
      if (state.screen !== 'gameOver' || questions.length === 0) return state;
      const blank = (): FastMoneyEntry[] =>
        questions.map(() => ({ text: '', points: 0, match: null, textShown: false, pointsShown: false }));
      const fastMoney: FastMoneyState = {
        team: action.team,
        questions,
        player: 0,
        entries: [blank(), blank()],
        hideFirst: false,
        timer: freshTimer(state.config, 0),
        finished: false,
      };
      return withFx({ ...state, screen: 'fastMoney', fastMoney }, ['roundStart']);
    }

    case 'FM_SET_ENTRY': {
      const fm = state.fastMoney;
      const entry = fm?.entries[action.player]?.[action.q];
      if (!fm || !entry) return state;
      const answers = fm.questions[action.q].answers;
      const next = { ...entry };
      if (action.text !== undefined) next.text = action.text;
      if (action.match !== undefined) {
        if (action.match !== null && !answers[action.match]) return state;
        next.match = action.match;
        next.points = action.match === null ? 0 : answers[action.match].points;
      }
      if (action.points !== undefined) next.points = Number.isFinite(action.points) ? Math.max(0, action.points) : 0;
      if (next.text === entry.text && next.match === entry.match && next.points === entry.points) return state;
      return { ...state, fastMoney: withEntry(fm, action.player, action.q, next) };
    }

    case 'FM_REVEAL': {
      const fm = state.fastMoney;
      const entry = fm?.entries[action.player]?.[action.q];
      if (!fm || !entry || entry.pointsShown) return state;
      if (!entry.textShown) {
        const fastMoney = withEntry(fm, action.player, action.q, { ...entry, textShown: true });
        return withFx({ ...state, fastMoney }, ['flip']);
      }
      const fastMoney = withEntry(fm, action.player, action.q, { ...entry, pointsShown: true });
      const next = { ...state, fastMoney };
      const cues: Cue[] = [entry.points > 0 ? 'ding' : 'buzzer'];
      if (!fmWon(state) && fmWon(next)) cues.push('win');
      return withFx(next, cues);
    }

    case 'FM_SET_PLAYER': {
      const fm = state.fastMoney;
      if (!fm) return state;
      const timer = freshTimer(state.config, action.player);
      const hideFirst = action.player === 1;
      if (fm.player === action.player && fm.hideFirst === hideFirst && sameTimer(fm.timer, timer)) return state;
      return withFm(state, fm, { player: action.player, timer, hideFirst });
    }

    case 'FM_HIDE_FIRST': {
      const fm = state.fastMoney;
      return !fm || fm.hideFirst === action.hide ? state : withFm(state, fm, { hideFirst: action.hide });
    }

    case 'FM_TIMER': {
      const fm = state.fastMoney;
      if (!fm) return state;
      const timer = nextTimer(fm.timer, action.op, action.now);
      return timer === fm.timer ? state : withFm(state, fm, { timer });
    }

    case 'FM_TIME_UP': {
      const fm = state.fastMoney;
      if (!fm || !isTimerRunning(fm.timer)) return state;
      return withFx(withFm(state, fm, { timer: { ...fm.timer, remainingMs: 0, startedAt: null } }), ['timeUp']);
    }

    case 'FM_DUPLICATE':
      return state.fastMoney ? withFx(state, ['duplicate']) : state;

    case 'FM_FINISH': {
      const fm = state.fastMoney;
      if (!fm || fm.finished) return state;
      // Like the show: player 1's answers come back up for the final tally.
      const next = withFm(state, fm, { finished: true, hideFirst: false });
      return withFx(next, [fmWon(next) ? 'win' : 'buzzer']);
    }

    case 'FM_EXIT':
      return state.screen === 'fastMoney' ? { ...state, screen: 'gameOver' } : state;

    case 'TOGGLE_SOUND':
      return { ...state, soundOn: !state.soundOn };

    default:
      action satisfies never;
      return state;
  }
}

function startRound(state: GameState): GameState {
  const [question, ...pool] = state.pool;
  const number = state.roundsPlayed + 1;
  const round: Round = {
    number,
    multiplier: multiplierFor(state.config, number),
    question,
    revealed: question.answers.map(() => false),
    questionVisible: false,
    strikes: 0,
    bank: 0,
    control: null,
    phase: 'faceoff',
    winner: null,
    awarded: 0,
  };
  return withFx({ ...state, screen: 'round', round, roundsPlayed: number, pool }, ['roundStart']);
}

function reveal(state: GameState, round: Round, index: number): GameState {
  const answer = round.question.answers[index];
  if (!answer || round.revealed[index]) return state;
  const revealed = [...round.revealed];
  revealed[index] = true;
  const scores = round.phase !== 'done';
  const next: Round = {
    ...round,
    revealed,
    questionVisible: true,
    bank: scores ? round.bank + answer.points * round.multiplier : round.bank,
  };
  const winner = revealWinner(next);
  if (winner === null) return withFx({ ...state, round: next }, ['ding']);
  return withFx(award(state, next, winner), ['ding', 'fanfare']);
}

function revealWinner(round: Round): TeamIndex | null {
  if (round.control === null) return null;
  if (round.phase === 'steal') return otherTeam(round.control);
  if (round.phase === 'play' && allRevealed(round)) return round.control;
  return null;
}

function strike(state: GameState, round: Round): GameState {
  switch (round.phase) {
    case 'faceoff':
      return withFx(withRound(state, round, { questionVisible: true }), ['strike'], 1);
    case 'play': {
      const strikes = round.strikes + 1;
      const phase = strikes >= STRIKES_TO_STEAL ? 'steal' : 'play';
      return withFx(withRound(state, round, { questionVisible: true, strikes, phase }), ['strike'], strikes);
    }
    case 'steal':
      if (round.control === null) return state;
      return withFx(award(state, { ...round, questionVisible: true }, round.control), ['strike', 'fanfare'], 1);
    case 'done':
      return state;
  }
}

/** Moves the round's bank to `team` and ends the round. */
function award(state: GameState, round: Round, team: TeamIndex): GameState {
  const scored = withTeam(state, team, { score: state.teams[team].score + round.bank });
  return withRound(scored, round, { phase: 'done', winner: team, awarded: round.bank });
}

function roundOnScreen(state: GameState): Round | null {
  return state.screen === 'round' ? state.round : null;
}

function withFx(state: GameState, cues: Cue[], strikes?: number): GameState {
  const fx: Fx = strikes === undefined ? { id: state.fx.id + 1, cues } : { id: state.fx.id + 1, cues, strikes };
  return { ...state, fx };
}

function withRound(state: GameState, round: Round, patch: Partial<Round>): GameState {
  return { ...state, round: { ...round, ...patch } };
}

function withTeam(state: GameState, index: TeamIndex, patch: Partial<Team>): GameState {
  return { ...state, teams: replaceAt(state.teams, index, { ...state.teams[index], ...patch }) };
}

function withFm(state: GameState, fm: FastMoneyState, patch: Partial<FastMoneyState>): GameState {
  return { ...state, fastMoney: { ...fm, ...patch } };
}

function withEntry(fm: FastMoneyState, player: PlayerIndex, q: number, entry: FastMoneyEntry): FastMoneyState {
  const row = fm.entries[player].map((e, i) => (i === q ? entry : e));
  return { ...fm, entries: replaceAt(fm.entries, player, row) };
}

function replaceAt<T>(pair: [T, T], index: 0 | 1, value: T): [T, T] {
  return index === 0 ? [value, pair[1]] : [pair[0], value];
}

function freshTimer(config: GameConfig, player: PlayerIndex): CountdownTimer {
  const durationMs = config.fastMoneySeconds[player] * 1000;
  return { durationMs, remainingMs: durationMs, startedAt: null };
}

function sameTimer(a: CountdownTimer, b: CountdownTimer): boolean {
  return a.durationMs === b.durationMs && a.remainingMs === b.remainingMs && a.startedAt === b.startedAt;
}

/** Returns `timer` itself when the op changes nothing. */
function nextTimer(timer: CountdownTimer, op: 'start' | 'pause' | 'reset', now: number): CountdownTimer {
  switch (op) {
    case 'start':
      return isTimerRunning(timer) || timer.remainingMs <= 0 ? timer : { ...timer, startedAt: now };
    case 'pause':
      return isTimerRunning(timer) ? { ...timer, remainingMs: timerRemaining(timer, now), startedAt: null } : timer;
    case 'reset': {
      const reset = { ...timer, remainingMs: timer.durationMs, startedAt: null };
      return sameTimer(timer, reset) ? timer : reset;
    }
  }
}
