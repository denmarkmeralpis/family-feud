// OWNER: infra agent (PLAN.md §9, package F).
import { useEffect, useMemo, useState } from 'react';
import type { GameState } from '../game/types';
import { shiftClock } from './boardState';
import { openChannel, type RelayLink } from './channel';

export interface BoardGame {
  state: GameState | null;
  /** 'no-host': the relay works, but nobody is hosting with this code right now. */
  link: 'connecting' | 'no-host' | 'live';
}

const PING_INTERVAL_MS = 2000;

/** Read-only mirror of the host's state for a display. Mount one per code. Semantics: PLAN.md §6. */
export function useBoardGame(code: string): BoardGame {
  const [state, setState] = useState<GameState | null>(null);
  const [relay, setRelay] = useState<RelayLink>('connecting');
  const [heardDirectly, setHeardDirectly] = useState(false);

  useEffect(() => {
    // Not randomUUID: browsers hide it on plain http.
    const board = Math.random().toString(36).slice(2);
    const channel = openChannel({
      code,
      onMessage(message, direct) {
        if (message.type !== 'state') return;
        setState(message.state && shiftClock(message.state, Date.now() - message.sentAt));
        if (direct) setHeardDirectly(true);
        // Lets a freshly (re)loaded host learn about this board right away.
        channel.post({ type: 'board-ping', board });
      },
      onLink(link) {
        setRelay(link);
        if (link === 'host-online') hello();
      },
    });
    const hello = () => channel.post({ type: 'board-hello', board });
    const bye = () => channel.post({ type: 'board-bye', board });
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) hello();
    };

    hello();
    const ping = setInterval(() => channel.post({ type: 'board-ping', board }), PING_INTERVAL_MS);
    window.addEventListener('pagehide', bye);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      clearInterval(ping);
      window.removeEventListener('pagehide', bye);
      window.removeEventListener('pageshow', onPageShow);
      bye();
      channel.close();
    };
  }, [code]);

  // With no relay, a board window in the host's browser still hears it directly.
  const link =
    relay === 'host-online' || (relay === 'connecting' && heardDirectly)
      ? 'live'
      : relay === 'host-offline'
        ? 'no-host'
        : 'connecting';
  return useMemo(() => ({ state, link }), [state, link]);
}
