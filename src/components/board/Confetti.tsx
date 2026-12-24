import type { CSSProperties } from 'react';

const COUNT = 80;
const COLORS = 6;
const SHAPES = ['rect', 'strip', 'dot'] as const;

// Deterministic pseudo-random in [0, 1), so every render and every window agrees.
function rand(i: number, salt: number): number {
  const x = Math.sin((i + 1) * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

const PIECES = Array.from({ length: COUNT }, (_, i) => {
  const shape = SHAPES[Math.floor(rand(i, 8) * SHAPES.length)];
  const w = 12 + rand(i, 4) * 14;
  const duration = 4.2 + rand(i, 3) * 3.6;
  return {
    shape,
    color: Math.floor(rand(i, 7) * COLORS),
    style: {
      '--x': `${(rand(i, 1) * 102 - 1).toFixed(2)}%`,
      '--y': `${Math.round(rand(i, 9) * 1000)}px`,
      '--w': `${Math.round(shape === 'strip' ? w * 0.45 : w)}px`,
      '--h': `${Math.round(shape === 'dot' ? w : shape === 'strip' ? w * 2.2 : w * 0.6)}px`,
      '--dur': `${duration.toFixed(2)}s`,
      '--delay': `${(-rand(i, 2) * duration).toFixed(2)}s`,
      '--drift': `${Math.round((rand(i, 6) * 2 - 1) * 160)}px`,
      '--tilt': `${Math.round(rand(i, 5) * 360)}deg`,
    } as CSSProperties,
  };
});

export function Confetti() {
  return (
    <div className="board-confetti" aria-hidden>
      {PIECES.map((p, i) => (
        <span key={i} className="board-confetti__piece" style={p.style}>
          <span className={`board-confetti__bit board-confetti__bit--${p.shape} board-confetti__bit--c${p.color}`} />
        </span>
      ))}
    </div>
  );
}
