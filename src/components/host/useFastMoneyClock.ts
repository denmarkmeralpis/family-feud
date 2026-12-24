import { useEffect, useEffectEvent, useState } from 'react';
import { timerRemaining } from '../../game/selectors';
import type { Action, CountdownTimer } from '../../game/types';

const TICK_MS = 100;

/** Milliseconds left on the clock, re-rendering every ~100 ms while it runs. */
export function useTimerRemaining(timer: CountdownTimer): number {
  const running = timer.startedAt !== null;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(id);
  }, [running, timer.startedAt]);
  // A stale `now` right after starting would read as more time than is left.
  return Math.min(timer.remainingMs, timerRemaining(timer, now));
}

/** Dispatches FM_TIME_UP once when a running clock reaches zero. Lives at the screen root. */
export function useTimeUp(timer: CountdownTimer | undefined, dispatch: (action: Action) => void): void {
  const startedAt = timer?.startedAt ?? null;
  const remainingMs = timer?.remainingMs ?? 0;
  const fire = useEffectEvent(() => dispatch({ type: 'FM_TIME_UP' }));

  useEffect(() => {
    if (startedAt === null) return;
    let fired = false;
    const check = () => {
      if (fired || timerRemaining({ durationMs: 0, remainingMs, startedAt }, Date.now()) > 0) return;
      fired = true;
      fire();
    };
    check();
    const id = setInterval(check, TICK_MS);
    return () => clearInterval(id);
  }, [startedAt, remainingMs]);
}
