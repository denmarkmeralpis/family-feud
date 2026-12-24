import { fmTotals, fmWon, leader, teamName } from '../../game/selectors';
import type { GameState, TeamIndex } from '../../game/types';
import { Confetti } from './Confetti';
import { FitText } from './FitText';
import { Logo } from './Logo';

function ScoreCard({ state, team, top }: { state: GameState; team: TeamIndex; top: boolean }) {
  return (
    <div className={`board-over__card ${top ? 'board-over__card--top' : ''}`}>
      <div className="board-over__card-name">
        <FitText text={teamName(state, team).toUpperCase()} max={46} min={22} align="center" />
      </div>
      <div className="board-over__card-score">{state.teams[team].score}</div>
    </div>
  );
}

export function GameOverView({ state }: { state: GameState }) {
  const lead = leader(state);
  const fm = state.fastMoney;
  const fmLine =
    fm && fm.finished
      ? `FAST MONEY · ${fmTotals(fm).revealed} POINTS${fmWon(state) ? ' · WON!' : ''}`
      : null;

  return (
    <div className={`board-over ${lead === null ? 'board-over--tie' : ''}`}>
      <Confetti />
      <div className="board-over__logo">
        <Logo width={420} />
      </div>
      <div className="board-over__headline">
        {lead === null ? (
          <div className="board-over__tie">IT'S A TIE!</div>
        ) : (
          <>
            <div className="board-over__winner">
              <FitText text={teamName(state, lead).toUpperCase()} max={150} min={64} align="center" />
            </div>
            <div className="board-over__win">WIN!</div>
          </>
        )}
      </div>
      <div className="board-over__scores">
        <ScoreCard state={state} team={0} top={lead === 0} />
        <div className="board-over__vs">FINAL</div>
        <ScoreCard state={state} team={1} top={lead === 1} />
      </div>
      {fmLine && <div className="board-over__fm">{fmLine}</div>}
    </div>
  );
}
