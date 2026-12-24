// OWNER: infra agent (PLAN.md §9, package F).
import type { GameState, Screen } from '../game/types';

export const GAME_STORAGE_KEY = 'ff.game.v1';

const SCREENS: Screen[] = ['title', 'round', 'gameOver', 'fastMoney'];

type Obj = Record<string, unknown>;

function isObj(value: unknown): value is Obj {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isRound(value: unknown): boolean {
  return (
    isObj(value) &&
    isObj(value.question) &&
    Array.isArray(value.question.answers) &&
    Array.isArray(value.revealed) &&
    typeof value.bank === 'number' &&
    typeof value.phase === 'string'
  );
}

function isFastMoney(value: unknown): boolean {
  return (
    isObj(value) &&
    Array.isArray(value.questions) &&
    Array.isArray(value.entries) &&
    value.entries.length === 2 &&
    value.entries.every(Array.isArray) &&
    isObj(value.timer)
  );
}

/**
 * Light structural check so a stale or hand-edited save (or a stray channel
 * message) can't crash the views. Not a full schema validation.
 */
export function isGameState(value: unknown): value is GameState {
  if (!isObj(value) || value.version !== 1) return false;
  const { config, teams, fx, round, fastMoney, screen } = value;
  return (
    isObj(config) &&
    Array.isArray(config.multipliers) &&
    Array.isArray(teams) &&
    teams.length === 2 &&
    teams.every((t) => isObj(t) && typeof t.name === 'string' && typeof t.score === 'number') &&
    SCREENS.includes(screen as Screen) &&
    (round === null || isRound(round)) &&
    (fastMoney === null || isFastMoney(fastMoney)) &&
    (screen !== 'round' || round !== null) &&
    (screen !== 'fastMoney' || fastMoney !== null) &&
    typeof value.roundsPlayed === 'number' &&
    Array.isArray(value.pool) &&
    Array.isArray(value.fastMoneyQuestions) &&
    typeof value.soundOn === 'boolean' &&
    isObj(fx) &&
    typeof fx.id === 'number' &&
    Array.isArray(fx.cues)
  );
}

// Accessing localStorage itself can throw (sandboxed iframes, blocked cookies).
function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Saved game or null. Must never throw (bad JSON, blocked storage, wrong version → null). */
export function loadSavedGame(): GameState | null {
  try {
    const raw = storage()?.getItem(GAME_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isGameState(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Persists the game; null removes it. Must never throw. */
export function saveGame(state: GameState | null): void {
  try {
    const store = storage();
    if (!store) return;
    if (state === null) store.removeItem(GAME_STORAGE_KEY);
    else store.setItem(GAME_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Quota exceeded or storage blocked: the game keeps running in memory.
  }
}
