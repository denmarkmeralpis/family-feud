const BASE_W = 900;
const BASE_H = 520;
const BULBS = 44;

// Bulbs sit on the middle of the gold rim (rim is 46px thick on the base logo).
const BULB_POSITIONS = Array.from({ length: BULBS }, (_, i) => {
  const a = (i / BULBS) * Math.PI * 2;
  return {
    left: BASE_W / 2 + Math.cos(a) * (BASE_W / 2 - 23),
    top: BASE_H / 2 + Math.sin(a) * (BASE_H / 2 - 23),
  };
});

/** The oval FAMILY FEUD logo, drawn at 900×520 and scaled to `width`. */
export function Logo({ width = BASE_W }: { width?: number }) {
  const scale = width / BASE_W;
  return (
    <div className="board-logo" style={{ width, height: BASE_H * scale }} role="img" aria-label="Family Feud">
      <div className="board-logo__base" style={{ transform: `scale(${scale})` }}>
        <div className="board-logo__rim" />
        {BULB_POSITIONS.map((p, i) => (
          <span
            key={i}
            className={`board-logo__bulb board-logo__bulb--${i % 2 ? 'b' : 'a'}`}
            style={{ left: p.left, top: p.top }}
          />
        ))}
        <div className="board-logo__face">
          <div className="board-logo__shine" />
          <div className="board-logo__words" aria-hidden>
            <span className="board-logo__family">FAMILY</span>
            <span className="board-logo__feud">FEUD</span>
          </div>
        </div>
      </div>
    </div>
  );
}
