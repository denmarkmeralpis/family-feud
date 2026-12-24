import { StrikeX } from './StrikeX';

export function StrikeRow({ strikes }: { strikes: number }) {
  return (
    <div className="board-strike-row" aria-label={`${strikes} of 3 strikes`}>
      {[0, 1, 2].map((i) => (
        <div key={i} className={`board-strike-row__box ${i < strikes ? 'board-strike-row__box--on' : ''}`}>
          <StrikeX className="board-strike-row__x" />
        </div>
      ))}
    </div>
  );
}
