import { FitText } from './FitText';

/** Slides up from the bottom when a round is won. */
export function RoundBanner({ winner, points }: { winner: string; points: number }) {
  const prize = points > 0 ? `${points} ${points === 1 ? 'POINT' : 'POINTS'}` : 'THE ROUND';
  return (
    <div className="board-banner" role="status">
      <div className="board-banner__ribbon">
        <FitText text={`${winner.toUpperCase()} WIN ${prize}!`} max={62} min={30} align="center" />
      </div>
    </div>
  );
}
