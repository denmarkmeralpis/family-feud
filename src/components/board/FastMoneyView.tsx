import { FAST_MONEY_QUESTION_COUNT } from '../../game/config';
import { fmTotals, fmWon, teamName } from '../../game/selectors';
import type { FastMoneyEntry, FastMoneyState, GameState } from '../../game/types';
import { Confetti } from './Confetti';
import { FastMoneyTimer } from './FastMoneyTimer';
import { FitText } from './FitText';
import { useAnimatedNumber } from './hooks';
import { Marquee } from './Marquee';

function FmRow({ entry, hidden }: { entry: FastMoneyEntry | undefined; hidden: boolean }) {
  if (!entry) {
    return (
      <div className="board-fm-row board-fm-row--empty" aria-hidden>
        <div className="board-fm-row__answer" />
        <div className="board-fm-row__points" />
      </div>
    );
  }
  const textOn = entry.textShown && !hidden;
  const pointsOn = entry.pointsShown && !hidden;
  return (
    <div className="board-fm-row">
      <div className={`board-fm-row__answer ${textOn ? 'board-fm-row--on' : ''}`}>
        <div className="board-fm-row__card">
          <div className="board-fm-row__face board-fm-row__face--front" />
          <div className="board-fm-row__face board-fm-row__face--back">
            {textOn && <FitText text={entry.text.toUpperCase()} max={54} min={24} />}
          </div>
        </div>
      </div>
      <div className={`board-fm-row__points ${pointsOn ? 'board-fm-row--on' : ''}`}>
        <div className="board-fm-row__card">
          <div className="board-fm-row__face board-fm-row__face--front" />
          <div className="board-fm-row__face board-fm-row__face--back">{pointsOn ? entry.points : ''}</div>
        </div>
      </div>
    </div>
  );
}

export function FastMoneyView({ state, fm }: { state: GameState; fm: FastMoneyState }) {
  const totals = fmTotals(fm);
  const won = fmWon(state);
  const total = useAnimatedNumber(totals.revealed, 700);
  const rows = Math.max(FAST_MONEY_QUESTION_COUNT, fm.questions.length);

  return (
    <div className={`board-fm ${won ? 'board-fm--won' : ''}`}>
      <header className="board-fm__header">
        <div className="board-fm__team">
          <div className="board-fm__team-name">
            <FitText text={teamName(state, fm.team).toUpperCase()} max={52} min={24} />
          </div>
          <div className="board-fm__player">PLAYER {fm.player + 1}</div>
        </div>
        <div className="board-fm__title">FAST MONEY</div>
        <div className="board-fm__clock">
          <FastMoneyTimer timer={fm.timer} />
        </div>
      </header>

      <Marquee className="board-fm__board">
        <div className="board-fm__grid">
          {([0, 1] as const).map((p) => (
            <div
              key={p}
              className={`board-fm__col ${fm.player === p && !fm.finished ? 'board-fm__col--active' : ''}`}
            >
              {Array.from({ length: rows }, (_, q) => (
                <FmRow
                  key={q}
                  entry={q < fm.questions.length ? fm.entries[p][q] : undefined}
                  hidden={p === 0 && fm.hideFirst}
                />
              ))}
            </div>
          ))}
        </div>
      </Marquee>

      <footer className="board-fm__footer">
        <div className="board-fm__goal">
          <span className="board-fm__goal-label">GOAL</span>
          <span className="board-fm__goal-value">{state.config.fastMoneyTarget}</span>
        </div>
        <div className="board-fm__total">
          <span className="board-fm__total-label">TOTAL</span>
          <span className="board-fm__total-value">{total}</span>
        </div>
      </footer>

      {won && <Confetti />}
      {(won || fm.finished) && (
        <div className={`board-result board-result--${won ? 'win' : 'close'}`} role="status">
          <div className="board-result__ribbon">{won ? 'WINNER!' : 'SO CLOSE!'}</div>
        </div>
      )}
    </div>
  );
}
