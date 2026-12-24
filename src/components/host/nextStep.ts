// Pure helpers for the host screen: next-step guidance (PLAN.md §8.2.1),
// labels and Fast Money answer matching.
import {
  canStartRound,
  fmTotals,
  fmWon,
  isTimerRunning,
  leader,
  multiplierLabel,
  otherTeam,
  plannedRounds,
  teamName,
} from '../../game/selectors';
import type { Action, Answer, GameState, TeamIndex } from '../../game/types';
import type { Route } from '../../hooks/useHashRoute';

export type StepCommand =
  | { kind: 'dispatch'; action: Action }
  | { kind: 'navigate'; route: Route }
  | { kind: 'timer'; op: 'start' | 'pause' };

export interface StepButton {
  id: string;
  label: string;
  command: StepCommand;
  kbd?: string;
  primary?: boolean;
}

export type StepTone = 'ready' | 'faceoff' | 'play' | 'steal' | 'done' | 'over' | 'fm';

export interface NextStep {
  tone: StepTone;
  text: string;
  sub?: string;
  /** What N triggers; always rendered first and highlighted. */
  primary: StepButton | null;
  /** Other buttons in the callout. */
  buttons: StepButton[];
  /** Commands for ← and → when they mean something here. */
  arrows?: [Action, Action];
}

const dispatchCmd = (action: Action): StepCommand => ({ kind: 'dispatch', action });

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

function teamChoices(state: GameState, verb: string, make: (team: TeamIndex) => Action): StepButton[] {
  return ([0, 1] as const).map((team) => ({
    id: `team-${team}`,
    label: `${teamName(state, team)} ${verb}`,
    command: dispatchCmd(make(team)),
    kbd: team === 0 ? '←' : '→',
    primary: true,
  }));
}

export function getNextStep(state: GameState): NextStep {
  const round = state.round;

  if (state.screen === 'title') {
    const ok = canStartRound(state);
    return {
      tone: 'ready',
      text: 'Teams are ready. Start when the room is.',
      sub: ok ? undefined : 'This pack has no questions left to play.',
      primary: ok
        ? { id: 'start', label: 'Start Round 1', command: dispatchCmd({ type: 'START_ROUND' }), kbd: 'N', primary: true }
        : null,
      buttons: [],
    };
  }

  if (state.screen === 'round' && round) {
    const ctl = round.control;
    const ctlName = ctl === null ? 'The playing team' : teamName(state, ctl);
    const control: [Action, Action] = [
      { type: 'SET_CONTROL', team: 0 },
      { type: 'SET_CONTROL', team: 1 },
    ];

    switch (round.phase) {
      case 'faceoff':
        if (!round.questionVisible) {
          return {
            tone: 'faceoff',
            text: 'Read the question aloud, then show it on the board.',
            primary: {
              id: 'show-question',
              label: 'Show question',
              command: dispatchCmd({ type: 'TOGGLE_QUESTION' }),
              kbd: 'N',
              primary: true,
            },
            buttons: [],
            arrows: control,
          };
        }
        return {
          tone: 'faceoff',
          text: 'Face-off! Reveal answers as players give them, or strike. Then pick who plays.',
          primary: null,
          buttons: teamChoices(state, 'play', (team) => ({ type: 'SET_CONTROL', team })),
          arrows: control,
        };
      case 'play': {
        const left = Math.max(0, 3 - round.strikes);
        return {
          tone: 'play',
          text: `${ctlName} is playing. Reveal correct answers, strike wrong ones. ${plural(left, 'strike')} left.`,
          primary: null,
          buttons: [],
          arrows: control,
        };
      }
      case 'steal': {
        const other = ctl === null ? 'The other team' : teamName(state, otherTeam(ctl));
        return {
          tone: 'steal',
          text: `${other} can steal with one guess! Reveal it to give them the bank, or strike to give it to ${ctlName}.`,
          primary: null,
          buttons: [],
        };
      }
      case 'done': {
        const leftovers = round.revealed.some((r) => !r);
        const next = canStartRound(state);
        return {
          tone: 'done',
          text:
            round.winner === null
              ? 'Round over.'
              : `${teamName(state, round.winner)} won ${plural(round.awarded, 'point')}.`,
          sub: leftovers ? 'Reveal leftovers for the audience if you like.' : undefined,
          primary: next
            ? { id: 'next', label: 'Next round', command: dispatchCmd({ type: 'START_ROUND' }), kbd: 'N', primary: true }
            : { id: 'finish', label: 'Finish game', command: dispatchCmd({ type: 'END_GAME' }), kbd: 'N', primary: true },
          buttons: [],
        };
      }
    }
  }

  if (state.screen === 'fastMoney' && state.fastMoney) return fastMoneyStep(state);

  // gameOver
  const lead = leader(state);
  const text = lead === null ? "It's a tie!" : `${teamName(state, lead)} wins!`;
  const fmReady = state.config.fastMoney && state.fastMoneyQuestions.length > 0;
  const extra: StepButton[] = [];
  if (state.pool.length > 0) {
    extra.push({ id: 'extra', label: 'Extra round', command: dispatchCmd({ type: 'EXTRA_ROUND' }) });
  }
  const newGame: StepButton = { id: 'new', label: 'New game', command: { kind: 'navigate', route: 'setup' } };

  if (state.fastMoney) {
    // Fast Money already played: FM_START would wipe it, so it is never the default.
    const fm = state.fastMoney;
    const shown = fmTotals(fm).revealed;
    const won = fmWon(state);
    return {
      tone: 'over',
      text,
      sub: `Fast Money: ${teamName(state, fm.team)} ${won ? 'won with' : 'scored'} ${plural(shown, 'point')}.`,
      primary: null,
      buttons: [
        { ...newGame, primary: true },
        { id: 'fm-again', label: 'Replay Fast Money', command: dispatchCmd({ type: 'FM_START', team: fm.team }) },
        ...extra,
      ],
    };
  }

  if (fmReady) {
    if (lead === null) {
      return {
        tone: 'over',
        text,
        sub: 'Which team plays Fast Money?',
        primary: null,
        buttons: [...teamChoices(state, 'play Fast Money', (team) => ({ type: 'FM_START', team })), ...extra, newGame],
        arrows: [
          { type: 'FM_START', team: 0 },
          { type: 'FM_START', team: 1 },
        ],
      };
    }
    return {
      tone: 'over',
      text,
      sub: `${teamName(state, lead)} plays Fast Money for ${state.config.fastMoneyTarget} points.`,
      primary: {
        id: 'fm',
        label: 'Play Fast Money',
        command: dispatchCmd({ type: 'FM_START', team: lead }),
        kbd: 'N',
        primary: true,
      },
      buttons: [...extra, newGame],
    };
  }

  return { tone: 'over', text, primary: null, buttons: [...extra, { ...newGame, primary: true }] };
}

function fastMoneyStep(state: GameState): NextStep {
  const fm = state.fastMoney!;
  const team = teamName(state, fm.team);
  const target = state.config.fastMoneyTarget;
  const totals = fmTotals(fm);
  const won = fmWon(state);
  const p = fm.player;
  const entries = fm.entries[p];
  const allShown = entries.every((e) => e.pointsShown);
  const started = entries.some((e) => e.text.trim() !== '' || e.textShown) || fm.timer.remainingMs < fm.timer.durationMs;
  const running = isTimerRunning(fm.timer);
  const secs = Math.round(fm.timer.durationMs / 1000);
  const base = { tone: 'fm' as const, primary: null };
  const finish: StepButton = {
    id: 'fm-finish',
    label: 'Finish Fast Money',
    command: dispatchCmd({ type: 'FM_FINISH' }),
    primary: true,
  };

  if (fm.finished) {
    return {
      ...base,
      text: won
        ? `${team} won Fast Money with ${plural(totals.revealed, 'point')}!`
        : `${team} finished Fast Money with ${totals.revealed} of ${target} points.`,
      sub: 'Head back to the results when you are ready.',
      buttons: [{ id: 'fm-exit', label: 'Back to results', command: dispatchCmd({ type: 'FM_EXIT' }), primary: true }],
    };
  }
  if (won) {
    return { ...base, text: `${totals.revealed} points! ${team} reached the goal of ${target}.`, sub: 'Finish Fast Money to celebrate.', buttons: [finish] };
  }
  if (running) {
    return {
      ...base,
      text: `Player ${p + 1} is answering. Type each answer as you hear it.`,
      sub: 'Space pauses the clock.',
      buttons: [{ id: 'fm-pause', label: 'Pause clock', command: { kind: 'timer', op: 'pause' }, kbd: 'Space' }],
    };
  }
  if (!allShown && started) {
    return {
      ...base,
      text: `Match Player ${p + 1}'s answers to the survey, then reveal each row: answer first, then points.`,
      sub: 'Keys 1–5 reveal rows. Enter in an answer box accepts the highlighted match.',
      buttons: [],
    };
  }
  if (!allShown) {
    const clock: StepButton = { id: 'fm-start', label: `Start ${secs}s clock`, command: { kind: 'timer', op: 'start' }, kbd: 'Space', primary: true };
    return p === 0
      ? { ...base, text: `Player 1 is up. Press Space to start the ${secs}-second clock, then read the five questions.`, buttons: [clock] }
      : {
          ...base,
          text: `Player 2 is up. Player 1's answers are hidden on the board. Press Space to start the ${secs}-second clock.`,
          sub: 'Press Duplicate (D) if they repeat an answer from Player 1.',
          buttons: [clock],
        };
  }
  if (p === 0) {
    return {
      ...base,
      text: `Player 1 scored ${plural(totals.byPlayer[0], 'point')}. Bring out Player 2.`,
      buttons: [
        { id: 'fm-p2', label: 'Switch to Player 2', command: dispatchCmd({ type: 'FM_SET_PLAYER', player: 1 }), primary: true },
      ],
    };
  }
  return {
    ...base,
    text: `All answers are in: ${totals.revealed} of ${target} points.`,
    sub: fm.hideFirst ? "Show Player 1's answers again, then finish." : undefined,
    buttons: fm.hideFirst
      ? [{ id: 'fm-unhide', label: 'Show Player 1 answers', command: dispatchCmd({ type: 'FM_HIDE_FIRST', hide: false }) }, finish]
      : [finish],
  };
}

/** "Round 2 of 4 · Double", "Round 5 · first to 300", etc. */
export function roundLabel(state: GameState): string {
  const planned = plannedRounds(state.config);
  const target = state.config.mode === 'target' ? `first to ${state.config.targetScore}` : null;
  switch (state.screen) {
    case 'title':
      return `Ready · ${planned !== null ? plural(planned, 'round') : target}`;
    case 'gameOver':
      return `Game over · ${plural(state.roundsPlayed, 'round')} played`;
    case 'fastMoney':
      return state.fastMoney ? `Fast Money · ${teamName(state, state.fastMoney.team)}` : 'Fast Money';
    case 'round': {
      const r = state.round;
      if (!r) return 'Round';
      const mult = multiplierLabel(r.multiplier);
      if (planned === null) return `Round ${r.number} · ${target}${r.multiplier > 1 ? ` · ${mult}` : ''}`;
      if (r.number > planned) return `Round ${r.number} · Extra · ${mult}`;
      return `Round ${r.number} of ${planned} · ${mult}`;
    }
  }
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Likely survey answer for typed text: exact, then containment either way. */
export function suggestMatch(text: string, answers: Answer[]): number | null {
  const t = normalize(text);
  if (t.length < 2) return null;
  const norm = answers.map((a) => normalize(a.text));
  const exact = norm.indexOf(t);
  if (exact >= 0) return exact;
  if (t.length >= 3) {
    const inside = norm.findIndex((a) => a.includes(t));
    if (inside >= 0) return inside;
  }
  const contains = norm.findIndex((a) => a.length >= 3 && t.includes(a));
  return contains >= 0 ? contains : null;
}
