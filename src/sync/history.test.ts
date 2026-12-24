import { describe, expect, it } from 'vitest';
import { demoState } from '../game/demo';
import type { Action, GameState } from '../game/types';
import { HISTORY_LIMIT, historyReducer, initHistory, type History, type HistoryAction } from './history';

function run(history: History, ...actions: Action[]): History {
  return actions.reduce((h, action) => historyReducer(h, { type: 'dispatch', action }), history);
}

const undo: HistoryAction = { type: 'undo' };
const type = (q: number, text: string, player: 0 | 1 = 1): Action => ({ type: 'FM_SET_ENTRY', player, q, text });
const entryText = (s: GameState | null, q: number, player: 0 | 1 = 1) => s?.fastMoney?.entries[player][q].text;

/** Deep-freezes so any mutation inside the reducers throws. */
function frozen<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) frozen(child);
  }
  return value;
}

describe('initHistory', () => {
  it('starts with no past', () => {
    const s = demoState('title');
    expect(initHistory(s)).toEqual({ present: s, past: [], lastAction: null });
    expect(initHistory(null).present).toBeNull();
  });
});

describe('dispatch', () => {
  it('ignores actions when there is no game', () => {
    const h = initHistory(null);
    expect(run(h, { type: 'ADJUST_SCORE', team: 0, delta: 5 })).toBe(h);
  });

  it('returns the same history for a no-op action', () => {
    const h = initHistory(demoState('title'));
    expect(run(h, { type: 'STRIKE' })).toBe(h);
    expect(run(h, { type: 'FM_REVEAL', player: 0, q: 0 })).toBe(h);
  });

  it('pushes the previous state for undoable actions', () => {
    const s = demoState('title');
    const action: Action = { type: 'ADJUST_SCORE', team: 1, delta: 10 };
    const h = run(initHistory(s), action);
    expect(h.present?.teams[1].score).toBe(10);
    expect(h.past).toEqual([s]);
    expect(h.past[0]).toBe(s);
    expect(h.lastAction).toBe(action);
  });

  it.each<Action>([
    { type: 'TOGGLE_SOUND' },
    { type: 'FM_TIMER', op: 'start', now: 1_000 },
  ])('does not push history for $type', (action) => {
    const s = demoState('fastMoney');
    const h = run(initHistory(s), action);
    expect(h.present).not.toBe(s);
    expect(h.past).toHaveLength(0);
  });

  it('does not push history for FM_TIME_UP', () => {
    const started = run(initHistory(demoState('fastMoney')), { type: 'FM_TIMER', op: 'start', now: 1_000 });
    const h = run(started, { type: 'FM_TIME_UP' });
    expect(h.present?.fastMoney?.timer.remainingMs).toBe(0);
    expect(h.past).toHaveLength(0);
  });

  it('keeps non-undoable changes in the present when pushing later', () => {
    const h = run(initHistory(demoState('title')), { type: 'TOGGLE_SOUND' }, { type: 'ADJUST_SCORE', team: 0, delta: 5 });
    expect(h.past).toHaveLength(1);
    expect(h.past[0].soundOn).toBe(false);
  });

  it(`caps history at ${HISTORY_LIMIT} entries, dropping the oldest`, () => {
    const actions: Action[] = Array.from({ length: 150 }, () => ({ type: 'ADJUST_SCORE', team: 0, delta: 1 }));
    const h = run(initHistory(demoState('title')), ...actions);
    expect(h.past).toHaveLength(HISTORY_LIMIT);
    expect(h.past[0].teams[0].score).toBe(50);
    expect(h.past[HISTORY_LIMIT - 1].teams[0].score).toBe(149);
    expect(h.present?.teams[0].score).toBe(150);
  });

  it('never mutates its input', () => {
    const h = frozen(run(initHistory(demoState('fastMoney')), type(2, 'T')));
    expect(() =>
      run(h, type(2, 'To'), { type: 'TOGGLE_SOUND' }, { type: 'FM_SET_ENTRY', player: 1, q: 2, match: 0 }),
    ).not.toThrow();
    expect(() => historyReducer(h, undo)).not.toThrow();
  });

  it('is deterministic, so StrictMode double calls agree', () => {
    const h = run(initHistory(demoState('title')), { type: 'RENAME_TEAM', team: 0, name: 'A' });
    const command: HistoryAction = { type: 'dispatch', action: { type: 'START_ROUND' } };
    expect(historyReducer(h, command)).toEqual(historyReducer(h, command));
    expect(historyReducer(h, undo)).toEqual(historyReducer(h, undo));
  });
});

describe('typing coalescing', () => {
  const start = () => initHistory(demoState('fastMoney'));

  it('merges consecutive text-only edits of the same entry into one step', () => {
    const h = run(start(), type(2, 'T'), type(2, 'To'), type(2, 'Tow'), type(2, 'Towel'));
    expect(entryText(h.present, 2)).toBe('Towel');
    expect(h.past).toHaveLength(1);
    expect(entryText(historyReducer(h, undo).present, 2)).toBe('');
  });

  it('starts a new step for a different question or player', () => {
    let h = run(start(), type(2, 'T'), type(2, 'To'), type(3, 'X'), type(3, 'Xy'));
    expect(h.past).toHaveLength(2);
    h = run(h, type(3, 'Xyz', 0));
    expect(h.past).toHaveLength(3);
  });

  it('does not merge edits that set match or points', () => {
    const h = run(
      start(),
      type(2, 'Tow'),
      { type: 'FM_SET_ENTRY', player: 1, q: 2, match: 0 },
      { type: 'FM_SET_ENTRY', player: 1, q: 2, text: 'Towel', points: 30 },
      type(2, 'Towels'),
    );
    expect(h.past).toHaveLength(4);
  });

  it('merges consecutive renames of the same team, but not of different teams', () => {
    const rename = (team: 0 | 1, name: string): Action => ({ type: 'RENAME_TEAM', team, name });
    let h = run(start(), rename(0, 'T'), rename(0, 'Ti'), rename(0, 'Tito'));
    expect(h.present?.teams[0].name).toBe('Tito');
    expect(h.past).toHaveLength(1);
    h = run(h, rename(1, 'L'), rename(1, 'Lo'));
    expect(h.past).toHaveLength(2);
    expect(historyReducer(h, undo).present?.teams).toMatchObject([{ name: 'Tito' }, { name: 'The Reyes' }]);
  });

  it('keeps merging across non-undoable actions', () => {
    const h = run(start(), type(2, 'T'), { type: 'TOGGLE_SOUND' }, type(2, 'To'));
    expect(h.past).toHaveLength(1);
  });

  it('starts a new step after an undo', () => {
    let h = run(start(), type(1, 'A'), type(2, 'T'));
    h = historyReducer(h, undo);
    expect(h.lastAction).toBeNull();
    h = run(h, type(1, 'Ab'));
    expect(h.past).toHaveLength(2);
  });
});

describe('undo', () => {
  it('does nothing without past states', () => {
    const h = initHistory(demoState('title'));
    expect(historyReducer(h, undo)).toBe(h);
    const empty = initHistory(null);
    expect(historyReducer(empty, undo)).toBe(empty);
  });

  it('restores the previous state step by step', () => {
    const s = demoState('title');
    let h = run(
      initHistory(s),
      { type: 'RENAME_TEAM', team: 0, name: 'Alpha' },
      { type: 'ADJUST_SCORE', team: 1, delta: 20 },
    );
    h = historyReducer(h, undo);
    expect(h.present?.teams).toEqual([{ name: 'Alpha', score: 0 }, s.teams[1]]);
    expect(h.past).toHaveLength(1);
    h = historyReducer(h, undo);
    expect(h.present?.teams).toEqual(s.teams);
    expect(h.past).toHaveLength(0);
  });

  it('keeps the current soundOn and bumps fx without cues', () => {
    let h = run(initHistory(demoState('title')), { type: 'START_ROUND' }, { type: 'TOGGLE_SOUND' });
    const before = h.present!;
    expect(before.fx.cues.length).toBeGreaterThan(0);
    h = historyReducer(h, undo);
    expect(h.present?.screen).toBe('title');
    expect(h.present?.soundOn).toBe(false);
    expect(h.present?.fx).toEqual({ id: before.fx.id + 1, cues: [] });
  });

  it('keeps fx ids monotonic over repeated undos', () => {
    let h = run(initHistory(demoState('title')), { type: 'START_ROUND' }, { type: 'STRIKE' }, { type: 'STRIKE' });
    const ids = [h.present!.fx.id];
    for (let i = 0; i < 3; i++) {
      h = historyReducer(h, undo);
      ids.push(h.present!.fx.id);
    }
    expect(ids).toEqual([...ids].sort((a, b) => a - b));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('leaves a paused Fast Money clock paused', () => {
    let h = run(
      initHistory(demoState('fastMoney')),
      { type: 'FM_TIMER', op: 'start', now: 1_000 },
      type(2, 'Towel'),
      { type: 'FM_TIMER', op: 'pause', now: 4_000 },
    );
    const paused = h.present!.fastMoney!.timer;
    expect(paused.startedAt).toBeNull();
    h = historyReducer(h, undo);
    expect(entryText(h.present, 2)).toBe('');
    expect(h.present?.fastMoney?.timer).toEqual(paused);
  });

  it("restores the clock when undoing a player switch", () => {
    const s = demoState('fastMoney');
    let h = run(initHistory(s), { type: 'FM_SET_PLAYER', player: 0 });
    expect(h.past).toHaveLength(1);
    h = historyReducer(h, undo);
    expect(h.present?.fastMoney?.player).toBe(1);
    expect(h.present?.fastMoney?.timer).toEqual(s.fastMoney!.timer);
  });
});

describe('replace and clear', () => {
  it('replace swaps the game and drops history', () => {
    const next = demoState('faceoff');
    const h = historyReducer(
      run(initHistory(demoState('title')), { type: 'ADJUST_SCORE', team: 0, delta: 5 }),
      { type: 'replace', state: next },
    );
    expect(h).toEqual({ present: next, past: [], lastAction: null });
  });

  it('replace works from no game', () => {
    const next = demoState('title');
    expect(historyReducer(initHistory(null), { type: 'replace', state: next }).present).toBe(next);
  });

  it('clear removes the game and history', () => {
    const h = historyReducer(run(initHistory(demoState('title')), { type: 'ADJUST_SCORE', team: 0, delta: 5 }), {
      type: 'clear',
    });
    expect(h).toEqual({ present: null, past: [], lastAction: null });
    expect(historyReducer(h, { type: 'clear' })).toBe(h);
    expect(historyReducer(h, undo)).toBe(h);
  });
});
