import { describe, expect, it } from 'vitest';
import { isGameState } from '../data/gameStorage';
import { DEMO_KINDS, demoState } from '../game/demo';
import { fmTotals, fmWon, timerRemaining } from '../game/selectors';
import type { GameState } from '../game/types';
import { shiftClock, toBoardState } from './boardState';

describe('toBoardState', () => {
  it.each(DEMO_KINDS)('is a valid state for the %s screen', (kind) => {
    expect(isGameState(toBoardState(demoState(kind)))).toBe(true);
  });

  it('leaves out every question that has not been played', () => {
    const state = demoState('play');
    expect(state.pool.length + state.fastMoneyQuestions.length).toBeGreaterThan(0);
    const sent = toBoardState(state);
    expect(sent.pool).toEqual([]);
    expect(sent.fastMoneyQuestions).toEqual([]);
  });

  it('sends only revealed answers, but one slot for each', () => {
    const state = demoState('play');
    const round = state.round!;
    expect(new Set(round.revealed)).toEqual(new Set([true, false]));
    const sent = toBoardState(state).round!.question.answers;
    expect(sent).toHaveLength(round.question.answers.length);
    round.question.answers.forEach((answer, i) => {
      expect(sent[i]).toEqual(round.revealed[i] ? answer : { text: '', points: 0 });
    });
  });

  it('sends the prompt only while it is on the board', () => {
    const state = demoState('play');
    const withPrompt = (questionVisible: boolean): GameState => ({
      ...state,
      round: { ...state.round!, questionVisible },
    });
    expect(toBoardState(withPrompt(true)).round!.question.prompt).toBe(state.round!.question.prompt);
    expect(toBoardState(withPrompt(false)).round!.question.prompt).toBe('');
  });

  it('hides Fast Money questions and answers that are not shown', () => {
    const state = demoState('fastMoney');
    const fm = state.fastMoney!;
    const entry = { text: 'Towel', points: 30, match: 0 };
    fm.entries[1][0] = { ...entry, textShown: false, pointsShown: false };
    fm.entries[1][1] = { ...entry, textShown: true, pointsShown: false };
    fm.entries[1][2] = { ...entry, textShown: true, pointsShown: true };
    const sent = toBoardState(state).fastMoney!;
    expect(sent.entries[1].slice(0, 3)).toMatchObject([
      { text: '', points: 0, match: null },
      { text: 'Towel', points: 0, match: null },
      { text: 'Towel', points: 30, match: null },
    ]);
    expect(sent.questions).toHaveLength(fm.questions.length);
    expect(sent.questions.every((q) => q.prompt === '' && q.answers.length === 0)).toBe(true);
  });

  it("covers player 1's answers for player 2 without changing the total", () => {
    const state = demoState('fastMoney');
    const fm = state.fastMoney!;
    fm.hideFirst = true;
    fm.entries[0][0] = { text: 'Towel', points: 30, match: 0, textShown: true, pointsShown: true };
    const sent = toBoardState(state);
    expect(sent.fastMoney!.entries[0].every((e) => e.text === '')).toBe(true);
    expect(fmTotals(sent.fastMoney!).revealed).toBe(fmTotals(fm).revealed);
  });

  it('keeps the win', () => {
    expect(fmWon(toBoardState(demoState('fastMoneyWin')))).toBe(true);
  });
});

describe('shiftClock', () => {
  const running = (startedAt: number | null): GameState => {
    const state = demoState('fastMoney');
    state.fastMoney!.timer = { durationMs: 20_000, remainingMs: 20_000, startedAt };
    return state;
  };

  it('shows the same time left on a device whose clock is an hour ahead', () => {
    const hostNow = 1_000_000;
    const boardNow = hostNow + 3_600_000;
    const shifted = shiftClock(running(hostNow - 5000), boardNow - hostNow);
    expect(timerRemaining(shifted.fastMoney!.timer, boardNow)).toBe(15_000);
  });

  it('leaves a paused clock and other screens alone', () => {
    const paused = running(null);
    expect(shiftClock(paused, 500)).toBe(paused);
    const title = demoState('title');
    expect(shiftClock(title, 500)).toBe(title);
  });
});
