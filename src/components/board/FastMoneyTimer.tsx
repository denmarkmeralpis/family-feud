import { isTimerRunning, timerRemaining } from '../../game/selectors';
import type { CountdownTimer } from '../../game/types';
import { useFrame } from './hooks';

const R = 84;
const CIRC = 2 * Math.PI * R;

/** Round countdown; re-renders every frame only while the timer runs. */
export function FastMoneyTimer({ timer }: { timer: CountdownTimer }) {
  const running = isTimerRunning(timer);
  useFrame(running);
  const remaining = timerRemaining(timer, Date.now());
  const seconds = Math.ceil(remaining / 1000);
  const frac = timer.durationMs > 0 ? Math.min(1, remaining / timer.durationMs) : 0;
  const low = seconds <= 5;

  return (
    <div
      className={`board-timer ${low ? 'board-timer--low' : ''} ${running ? 'board-timer--running' : ''} ${remaining <= 0 ? 'board-timer--out' : ''}`}
      role="timer"
      aria-label={`${seconds} seconds left`}
    >
      <svg className="board-timer__ring" viewBox="0 0 200 200" aria-hidden>
        <circle className="board-timer__track" cx="100" cy="100" r={R} />
        <circle
          className="board-timer__progress"
          cx="100"
          cy="100"
          r={R}
          strokeDasharray={CIRC}
          strokeDashoffset={CIRC * (1 - frac)}
        />
      </svg>
      <span className="board-timer__value">{seconds}</span>
    </div>
  );
}
