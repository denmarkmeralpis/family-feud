// OWNER: infra agent (PLAN.md §9, package F).
import { useEffect, useMemo, useRef, useState } from 'react';
import { GAME_STORAGE_KEY, loadSavedGame } from '../data/gameStorage';
import type { GameState } from '../game/types';
import { openChannel } from './channel';

export interface BoardGame {
  state: GameState | null;
  /** True once a host window has sent state over the channel. */
  hostSeen: boolean;
}

const PING_INTERVAL_MS = 2000;

/** Read-only mirror of the host's state for the audience window. Semantics: PLAN.md §6. */
export function useBoardGame(): BoardGame {
  const [state, setState] = useState<GameState | null>(loadSavedGame);
  const [hostSeen, setHostSeen] = useState(false);
  const channelLive = useRef(false);

  useEffect(() => {
    const channel = openChannel((message) => {
      if (message.type !== 'state') return;
      channelLive.current = true;
      setState(message.state);
      setHostSeen(true);
      // Lets a freshly (re)loaded host learn about this board right away.
      channel.post({ type: 'board-ping' });
    });
    const hello = () => channel.post({ type: 'board-hello' });
    const bye = () => channel.post({ type: 'board-bye' });
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) hello();
    };
    // Fallback for browsers without BroadcastChannel. Once the channel works it
    // is authoritative, so a late storage event can't roll the board back.
    const onStorage = (event: StorageEvent) => {
      if (channelLive.current) return;
      if (event.key !== null && event.key !== GAME_STORAGE_KEY) return;
      setState(loadSavedGame());
      if (event.key !== null) setHostSeen(true);
    };

    hello();
    const ping = setInterval(() => channel.post({ type: 'board-ping' }), PING_INTERVAL_MS);
    window.addEventListener('pagehide', bye);
    window.addEventListener('pageshow', onPageShow);
    window.addEventListener('storage', onStorage);
    return () => {
      clearInterval(ping);
      window.removeEventListener('pagehide', bye);
      window.removeEventListener('pageshow', onPageShow);
      window.removeEventListener('storage', onStorage);
      bye();
      channel.close();
    };
  }, []);

  return useMemo(() => ({ state, hostSeen }), [state, hostSeen]);
}
