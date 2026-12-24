import { FitText } from './FitText';
import { useAnimatedNumber } from './hooks';

export type PlateMode = 'idle' | 'playing' | 'stealing' | 'winner';

interface TeamPlateProps {
  name: string;
  score: number;
  side: 'left' | 'right';
  mode: PlateMode;
  /** Shown in the tag when mode is 'winner'. */
  awarded?: number;
}

export function TeamPlate({ name, score, side, mode, awarded = 0 }: TeamPlateProps) {
  const shown = useAnimatedNumber(score, 900);
  const tag =
    mode === 'playing'
      ? 'PLAYING'
      : mode === 'stealing'
        ? 'STEAL!'
        : mode === 'winner'
          ? awarded > 0
            ? `+${awarded}`
            : 'WINNER'
          : null;
  return (
    <div className={`board-plate board-plate--${side} board-plate--${mode}`}>
      <div className="board-plate__name">
        <FitText text={name.toUpperCase()} max={44} min={22} align="center" />
      </div>
      <div className="board-plate__score">{shown}</div>
      {tag && <div className="board-plate__tag">{tag}</div>}
    </div>
  );
}
