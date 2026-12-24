// OWNER: infra agent (PLAN.md §9, package F).
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { loadSavedGame, saveGame } from '../data/gameStorage';
import type { Action, GameState } from '../game/types';
import { openChannel, type Channel } from './channel';
import { historyReducer, initHistory } from './history';

export interface HostGame {
  /** null when no game exists (setup screen). */
  state: GameState | null;
  dispatch(action: Action): void;
  undo(): void;
  canUndo: boolean;
  /** Replace the current game (from setup) and clear undo history. */
  newGame(state: GameState): void;
  /** Discard the current game and its saved copy. */
  clearGame(): void;
  /** A board window has pinged within the last 5 seconds. */
  boardConnected: boolean;
}

const PRESENCE_TIMEOUT_MS = 5000;
const PRESENCE_CHECK_MS = 1000;

/** Owns the authoritative game state in the host window. Semantics: PLAN.md §6. */
export function useHostGame(): HostGame {
  const [history, send] = useReducer(historyReducer, null, () => initHistory(loadSavedGame()));
  const { present } = history;
  const canUndo = history.past.length > 0;

  const presentRef = useRef(present);
  const channelRef = useRef<Channel | null>(null);
  const lastPingRef = useRef(0);
  const [boardConnected, setBoardConnected] = useState(false);

  useEffect(() => {
    const markAlive = () => {
      lastPingRef.current = Date.now();
      setBoardConnected(true);
    };
    const channel = openChannel((message) => {
      switch (message.type) {
        case 'board-hello':
          channel.post({ type: 'state', state: presentRef.current });
          markAlive();
          break;
        case 'board-ping':
          markAlive();
          break;
        case 'board-bye':
          lastPingRef.current = 0;
          setBoardConnected(false);
          break;
      }
    });
    channelRef.current = channel;
    const check = setInterval(() => {
      setBoardConnected(Date.now() - lastPingRef.current < PRESENCE_TIMEOUT_MS);
    }, PRESENCE_CHECK_MS);
    return () => {
      clearInterval(check);
      channel.close();
      if (channelRef.current === channel) channelRef.current = null;
    };
  }, []);

  // Declared after the channel effect so the first broadcast has an open channel.
  useEffect(() => {
    presentRef.current = present;
    saveGame(present);
    channelRef.current?.post({ type: 'state', state: present });
  }, [present]);

  const dispatch = useCallback((action: Action) => send({ type: 'dispatch', action }), []);
  const undo = useCallback(() => send({ type: 'undo' }), []);
  const newGame = useCallback((state: GameState) => send({ type: 'replace', state }), []);
  const clearGame = useCallback(() => {
    saveGame(null);
    send({ type: 'clear' });
  }, []);

  return useMemo(
    () => ({ state: present, dispatch, undo, canUndo, newGame, clearGame, boardConnected }),
    [present, dispatch, undo, canUndo, newGame, clearGame, boardConnected],
  );
}
