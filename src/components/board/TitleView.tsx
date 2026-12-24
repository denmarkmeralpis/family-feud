import { teamName } from '../../game/selectors';
import type { GameState } from '../../game/types';
import { FitText } from './FitText';
import { Logo } from './Logo';

export function TitleView({ state }: { state: GameState | null }) {
  return (
    <div className="board-title">
      <div className="board-title__logo">
        <Logo width={1060} />
      </div>
      {state ? (
        <div className="board-title__matchup">
          <div className="board-title__team">
            <FitText text={teamName(state, 0).toUpperCase()} max={76} min={34} align="center" />
          </div>
          <div className="board-title__vs">VS</div>
          <div className="board-title__team">
            <FitText text={teamName(state, 1).toUpperCase()} max={76} min={34} align="center" />
          </div>
        </div>
      ) : (
        <div className="board-title__waiting">
          Waiting for the host<span className="board-title__dots">…</span>
        </div>
      )}
    </div>
  );
}
