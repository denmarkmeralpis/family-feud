// OWNER: infra agent (PLAN.md §9, package F).
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { loadSavedGame, saveGame } from '../data/gameStorage';
import type { Action, GameState } from '../game/types';
import { toBoardState } from './boardState';
import { openChannel, type Channel } from './channel';
import { historyReducer, initHistory } from './history';
import { createSession, loadSession, saveSession, type HostSession } from './session';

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
  /** What displays enter to follow this host. null until the first game. */
  code: string | null;
  /** Switch to a fresh code, disconnecting every display. */
  newCode(): void;
  /** Displays on other devices can connect: the relay is reachable and the code is ours. */
  relayOnline: boolean;
  /** Displays that have pinged within the last 5 seconds. */
  displays: number;
}

const PRESENCE_TIMEOUT_MS = 5000;
const PRESENCE_CHECK_MS = 1000;

function initSession(): HostSession | null {
  // Only a browser that hosts gets a code: the setup screen also opens on TVs about to join one.
  return loadSession() ?? (loadSavedGame() ? createSession() : null);
}

function postState(channel: Channel | null, state: GameState | null): void {
  channel?.post({ type: 'state', state: state && toBoardState(state), sentAt: Date.now() });
}

/** Owns the authoritative game state in the host window. Semantics: PLAN.md §6. */
export function useHostGame(): HostGame {
  const [history, send] = useReducer(historyReducer, null, () => initHistory(loadSavedGame()));
  const { present } = history;
  const canUndo = history.past.length > 0;

  const [session, setSession] = useState(initSession);
  const [relayOnline, setRelayOnline] = useState(false);
  const [displays, setDisplays] = useState(0);
  const presentRef = useRef(present);
  const channelRef = useRef<Channel | null>(null);

  useEffect(() => {
    if (!session) return;
    saveSession(session);

    const lastSeen = new Map<string, number>();
    const count = () => {
      const cutoff = Date.now() - PRESENCE_TIMEOUT_MS;
      for (const [board, at] of lastSeen) if (at < cutoff) lastSeen.delete(board);
      setDisplays(lastSeen.size);
    };

    const channel = openChannel({
      code: session.code,
      hostKey: session.key,
      onMessage(message) {
        if (message.type === 'state') return;
        if (message.type === 'board-hello') postState(channel, presentRef.current);
        if (message.type === 'board-bye') lastSeen.delete(message.board);
        else lastSeen.set(message.board, Date.now());
        count();
      },
      onLink(link) {
        setRelayOnline(link === 'joined');
        // Boards may have missed changes while the connection was down.
        if (link === 'joined') postState(channel, presentRef.current);
        if (link === 'code-taken') setSession(createSession());
      },
    });
    channelRef.current = channel;
    const check = setInterval(count, PRESENCE_CHECK_MS);

    return () => {
      clearInterval(check);
      channel.close();
      if (channelRef.current === channel) channelRef.current = null;
      setRelayOnline(false);
      setDisplays(0);
    };
  }, [session]);

  // Declared after the channel effect so the first broadcast has an open channel.
  useEffect(() => {
    presentRef.current = present;
    saveGame(present);
    postState(channelRef.current, present);
  }, [present]);

  const dispatch = useCallback((action: Action) => send({ type: 'dispatch', action }), []);
  const undo = useCallback(() => send({ type: 'undo' }), []);
  const newGame = useCallback((state: GameState) => {
    const fresh = createSession();
    setSession((current) => current ?? fresh);
    send({ type: 'replace', state });
  }, []);
  const clearGame = useCallback(() => {
    saveGame(null);
    send({ type: 'clear' });
  }, []);
  const newCode = useCallback(() => {
    // Takes the game off the displays that are about to lose their host.
    postState(channelRef.current, null);
    setSession(createSession());
  }, []);

  const code = session?.code ?? null;
  return useMemo(
    () => ({ state: present, dispatch, undo, canUndo, newGame, clearGame, code, newCode, relayOnline, displays }),
    [present, dispatch, undo, canUndo, newGame, clearGame, code, newCode, relayOnline, displays],
  );
}
