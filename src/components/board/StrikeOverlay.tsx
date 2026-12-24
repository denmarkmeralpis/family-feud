import { useEffect, useRef, useState } from 'react';
import type { Fx } from '../../game/types';
import { StrikeX } from './StrikeX';

const SHOW_MS = 1250;

interface Flash {
  key: number;
  count: number;
}

/** Big red X's, shown only when fx.id changes after mount and the fx carries strikes. */
export function StrikeOverlay({ fx }: { fx: Fx | undefined }) {
  const id = fx?.id;
  const strikes = fx?.strikes ?? 0;
  const lastId = useRef(id);
  const [flash, setFlash] = useState<Flash | null>(null);

  useEffect(() => {
    const prev = lastId.current;
    lastId.current = id;
    // undefined → id is the first state arriving from the host, not a new effect.
    if (id === undefined || prev === undefined || id === prev || strikes <= 0) return;
    setFlash({ key: id, count: Math.min(3, strikes) });
  }, [id, strikes]);

  useEffect(() => {
    if (!flash) return;
    const t = window.setTimeout(() => setFlash(null), SHOW_MS);
    return () => window.clearTimeout(t);
  }, [flash]);

  if (!flash) return null;
  return (
    <div key={flash.key} className="board-strikes" aria-hidden>
      <div className="board-strikes__flash" />
      <div className="board-strikes__row">
        {Array.from({ length: flash.count }, (_, i) => (
          <StrikeX key={i} className="board-strikes__x" />
        ))}
      </div>
    </div>
  );
}
