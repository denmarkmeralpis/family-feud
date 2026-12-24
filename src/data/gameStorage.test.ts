import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEMO_KINDS, demoState } from '../game/demo';
import { GAME_STORAGE_KEY, isGameState, loadSavedGame, saveGame } from './gameStorage';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  clear() {
    this.map.clear();
  }
  getItem(key: string) {
    return this.map.get(key) ?? null;
  }
  key(index: number) {
    return [...this.map.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
  setItem(key: string, value: string) {
    this.map.set(key, String(value));
  }
}

let store: MemoryStorage;

beforeEach(() => {
  store = new MemoryStorage();
  vi.stubGlobal('localStorage', store);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('saveGame / loadSavedGame', () => {
  it.each(DEMO_KINDS)('round-trips the %s demo state', (kind) => {
    const state = demoState(kind);
    saveGame(state);
    expect(store.getItem(GAME_STORAGE_KEY)).toBe(JSON.stringify(state));
    expect(loadSavedGame()).toEqual(state);
  });

  it('returns null when nothing is saved', () => {
    expect(loadSavedGame()).toBeNull();
  });

  it('removes the saved game when saving null', () => {
    saveGame(demoState('title'));
    saveGame(null);
    expect(store.getItem(GAME_STORAGE_KEY)).toBeNull();
    expect(loadSavedGame()).toBeNull();
  });

  it('returns null for bad JSON', () => {
    store.setItem(GAME_STORAGE_KEY, '{"version":1,');
    expect(loadSavedGame()).toBeNull();
  });

  it('returns null for another version', () => {
    store.setItem(GAME_STORAGE_KEY, JSON.stringify({ ...demoState('title'), version: 2 }));
    expect(loadSavedGame()).toBeNull();
  });

  it.each([
    ['a string', '"hello"'],
    ['an array', '[1,2]'],
    ['null', 'null'],
    ['a version-only object', '{"version":1}'],
  ])('returns null for %s', (_, raw) => {
    store.setItem(GAME_STORAGE_KEY, raw);
    expect(loadSavedGame()).toBeNull();
  });

  it('never throws when storage is blocked', () => {
    const throwing = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {
        throw new Error('SecurityError');
      },
    };
    vi.stubGlobal('localStorage', throwing);
    expect(loadSavedGame()).toBeNull();
    expect(() => saveGame(demoState('title'))).not.toThrow();
    expect(() => saveGame(null)).not.toThrow();
  });

  it('never throws when the localStorage getter itself throws', () => {
    vi.unstubAllGlobals();
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('SecurityError');
      },
    });
    try {
      expect(loadSavedGame()).toBeNull();
      expect(() => saveGame(demoState('title'))).not.toThrow();
    } finally {
      if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
      else delete (globalThis as { localStorage?: unknown }).localStorage;
    }
  });

  it('never throws without localStorage at all', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(loadSavedGame()).toBeNull();
    expect(() => saveGame(demoState('title'))).not.toThrow();
  });
});

describe('isGameState', () => {
  it.each(DEMO_KINDS)('accepts the %s demo state', (kind) => {
    expect(isGameState(demoState(kind))).toBe(true);
  });

  it('rejects broken shapes', () => {
    const s = demoState('play');
    expect(isGameState({ ...s, teams: [s.teams[0]] })).toBe(false);
    expect(isGameState({ ...s, teams: [s.teams[0], { name: 'B' }] })).toBe(false);
    expect(isGameState({ ...s, screen: 'lobby' })).toBe(false);
    expect(isGameState({ ...s, round: null })).toBe(false);
    expect(isGameState({ ...s, round: { ...s.round, question: null } })).toBe(false);
    expect(isGameState({ ...s, fx: { id: '1', cues: [] } })).toBe(false);
    expect(isGameState({ ...s, pool: undefined })).toBe(false);
    expect(isGameState({ ...demoState('fastMoney'), fastMoney: null })).toBe(false);
    const fm = demoState('fastMoney');
    expect(isGameState({ ...fm, fastMoney: { ...fm.fastMoney, entries: [[]] } })).toBe(false);
  });
});
