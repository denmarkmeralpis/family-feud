// Pure derived values shared by the host and board views.
import type { CountdownTimer, FastMoneyState, GameConfig, GameState, Round, TeamIndex } from './types';

export function otherTeam(team: TeamIndex): TeamIndex {
  return team === 0 ? 1 : 0;
}

export function multiplierFor(config: GameConfig, roundNumber: number): number {
  const list = config.multipliers.length ? config.multipliers : [1];
  return list[Math.max(0, Math.min(roundNumber - 1, list.length - 1))];
}

export function multiplierLabel(multiplier: number): string {
  if (multiplier === 1) return 'Single';
  if (multiplier === 2) return 'Double';
  if (multiplier === 3) return 'Triple';
  return `${multiplier}×`;
}

/** Number of rounds in 'rounds' mode; null in 'target' mode. */
export function plannedRounds(config: GameConfig): number | null {
  return config.mode === 'rounds' ? config.multipliers.length : null;
}

/** Display name with a fallback for blank names. */
export function teamName(state: GameState, team: TeamIndex): string {
  return state.teams[team].name.trim() || `Team ${team + 1}`;
}

export function allRevealed(round: Round): boolean {
  return round.revealed.every(Boolean);
}

/** True when no round is in progress and the game's end condition is met. */
export function isGameDecided(state: GameState): boolean {
  if (state.round && state.round.phase !== 'done') return false;
  if (state.config.mode === 'rounds') return state.roundsPlayed >= state.config.multipliers.length;
  return state.teams.some((t) => t.score >= state.config.targetScore);
}

/** Whether START_ROUND would do something. */
export function canStartRound(state: GameState): boolean {
  if (state.pool.length === 0) return false;
  if (state.screen === 'title') return true;
  return state.screen === 'round' && state.round?.phase === 'done' && !isGameDecided(state);
}

/** Whether SWAP_QUESTION would do something. */
export function canSwapQuestion(state: GameState): boolean {
  const round = state.round;
  return (
    state.screen === 'round' &&
    !!round &&
    round.phase === 'faceoff' &&
    !round.revealed.some(Boolean) &&
    state.pool.length > 0
  );
}

/** Team with the higher score, or null on a tie. */
export function leader(state: GameState): TeamIndex | null {
  const [a, b] = state.teams;
  if (a.score === b.score) return null;
  return a.score > b.score ? 0 : 1;
}

export function isTimerRunning(timer: CountdownTimer): boolean {
  return timer.startedAt !== null;
}

/** Milliseconds left at `now`, never negative. */
export function timerRemaining(timer: CountdownTimer, now: number): number {
  if (timer.startedAt === null) return Math.max(0, timer.remainingMs);
  // min() guards against the clock jumping backwards.
  return Math.max(0, Math.min(timer.remainingMs, timer.remainingMs - (now - timer.startedAt)));
}

export interface FastMoneyTotals {
  /** Sum of every entered answer per player (host view). */
  byPlayer: [number, number];
  /** byPlayer[0] + byPlayer[1]. */
  total: number;
  /** Sum of points currently shown on the board (audience view). */
  revealed: number;
}

export function fmTotals(fm: FastMoneyState): FastMoneyTotals {
  const sum = (player: 0 | 1) => fm.entries[player].reduce((acc, e) => acc + e.points, 0);
  const byPlayer: [number, number] = [sum(0), sum(1)];
  const revealed = [...fm.entries[0], ...fm.entries[1]]
    .filter((e) => e.pointsShown)
    .reduce((acc, e) => acc + e.points, 0);
  return { byPlayer, total: byPlayer[0] + byPlayer[1], revealed };
}

/** Fast Money is won once the points shown on the board reach the target. */
export function fmWon(state: GameState): boolean {
  if (!state.fastMoney) return false;
  return fmTotals(state.fastMoney).revealed >= state.config.fastMoneyTarget;
}
