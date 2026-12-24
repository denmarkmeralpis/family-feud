// OWNER: infra agent (PLAN.md §9, package F). Pure undo history around gameReducer (PLAN.md §6).
import { gameReducer } from '../game/reducer';
import type { Action, ActionType, GameState } from '../game/types';

export const HISTORY_LIMIT = 100;

export interface History {
  present: GameState | null;
  /** Oldest first; the last item is what undo restores. */
  past: GameState[];
  /** Last action that went through history, used to coalesce typing. */
  lastAction: Action | null;
}

export type HistoryAction =
  | { type: 'dispatch'; action: Action }
  | { type: 'undo' }
  | { type: 'replace'; state: GameState }
  | { type: 'clear' };

const NOT_UNDOABLE: ReadonlySet<ActionType> = new Set(['TOGGLE_SOUND', 'FM_TIMER', 'FM_TIME_UP']);

export function initHistory(present: GameState | null): History {
  return { present, past: [], lastAction: null };
}

function isTyping(action: Action): action is Extract<Action, { type: 'FM_SET_ENTRY' }> {
  return (
    action.type === 'FM_SET_ENTRY' &&
    action.text !== undefined &&
    action.match === undefined &&
    action.points === undefined
  );
}

/** Consecutive keystrokes into the same field collapse into one undo step. */
function coalesces(prev: Action | null, next: Action): boolean {
  if (prev === null) return false;
  if (prev.type === 'RENAME_TEAM' && next.type === 'RENAME_TEAM') return prev.team === next.team;
  return isTyping(prev) && isTyping(next) && prev.player === next.player && prev.q === next.q;
}

/**
 * The state undo goes back to. Settings that aren't undoable stay as they are
 * now: soundOn, and the Fast Money clock while the same player's turn is on
 * (otherwise undoing a typo would restart a paused timer or replay timeUp).
 */
function restore(previous: GameState, present: GameState): GameState {
  const prevFm = previous.fastMoney;
  const curFm = present.fastMoney;
  const keepTimer =
    prevFm !== null &&
    curFm !== null &&
    prevFm.player === curFm.player &&
    prevFm.timer.durationMs === curFm.timer.durationMs;
  return {
    ...previous,
    soundOn: present.soundOn,
    fastMoney: keepTimer ? { ...prevFm, timer: curFm.timer } : prevFm,
    fx: { id: present.fx.id + 1, cues: [] },
  };
}

export function historyReducer(history: History, command: HistoryAction): History {
  switch (command.type) {
    case 'dispatch': {
      const { present } = history;
      if (present === null) return history;
      const { action } = command;
      const next = gameReducer(present, action);
      if (next === present) return history;
      if (NOT_UNDOABLE.has(action.type)) return { ...history, present: next };
      if (coalesces(history.lastAction, action)) return { ...history, present: next, lastAction: action };
      const past = [...history.past, present];
      if (past.length > HISTORY_LIMIT) past.splice(0, past.length - HISTORY_LIMIT);
      return { present: next, past, lastAction: action };
    }
    case 'undo': {
      const { present, past } = history;
      if (present === null || past.length === 0) return history;
      return {
        present: restore(past[past.length - 1], present),
        past: past.slice(0, -1),
        lastAction: null,
      };
    }
    case 'replace':
      return initHistory(command.state);
    case 'clear':
      return history.present === null && history.past.length === 0 ? history : initHistory(null);
  }
}
