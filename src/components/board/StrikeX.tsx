import { useId } from 'react';

const X_POINTS = '20,5 50,35 80,5 95,20 65,50 95,80 80,95 50,65 20,95 5,80 35,50 5,20';

/** The red Family Feud X with a white rim. */
export function StrikeX({ className = '' }: { className?: string }) {
  const id = useId();
  const grad = `${id}-fill`;
  return (
    <svg className={`board-x ${className}`} viewBox="-4 -4 108 108" aria-hidden>
      <defs>
        <linearGradient id={grad} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className="board-x__stop-top" />
          <stop offset="0.55" className="board-x__stop-mid" />
          <stop offset="1" className="board-x__stop-bottom" />
        </linearGradient>
      </defs>
      <polygon className="board-x__rim" points={X_POINTS} />
      <polygon className="board-x__fill" points={X_POINTS} fill={`url(#${grad})`} />
    </svg>
  );
}
