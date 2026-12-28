import { useRef } from 'react';
import { fmTotals, fmWon, isTimerRunning, teamName } from '../../game/selectors';
import type { Action, FastMoneyEntry, FastMoneyState, GameState, PlayerIndex, Question } from '../../game/types';
import { CheckIcon, EyeIcon, EyeOffIcon } from './icons';
import { suggestMatch } from './nextStep';
import { useTimerRemaining } from './useFastMoneyClock';

interface FastMoneyPanelProps {
  state: GameState;
  fm: FastMoneyState;
  dispatch(action: Action): void;
  onTimer(op: 'start' | 'pause' | 'reset'): void;
}

export function FastMoneyPanel({ state, fm, dispatch, onTimer }: FastMoneyPanelProps) {
  const totals = fmTotals(fm);
  const won = fmWon(state);
  const target = state.config.fastMoneyTarget;
  const player = fm.player;
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const p1Done = fm.entries[0].every((e) => e.pointsShown);
  const allDone = fm.entries[1].every((e) => e.pointsShown);

  const focusRow = (q: number) => {
    const el = inputs.current[q];
    if (el) el.focus();
    else (document.activeElement as HTMLElement | null)?.blur();
  };

  return (
    <section className="ui-card host-fm" aria-label="Fast Money">
      <header className="host-fm-head">
        <div className="host-fm-title">
          <span className="host-fm-brand">Fast Money</span>
          <span className="host-fm-team">{teamName(state, fm.team)}</span>
        </div>
        <dl className="host-fm-totals">
          <div className={player === 0 ? 'is-current' : ''}>
            <dt>Player 1</dt>
            <dd>{totals.byPlayer[0]}</dd>
          </div>
          <div className={player === 1 ? 'is-current' : ''}>
            <dt>Player 2</dt>
            <dd>{totals.byPlayer[1]}</dd>
          </div>
          <div>
            <dt>Total</dt>
            <dd>
              {totals.total}
              <small> / {target}</small>
            </dd>
          </div>
          <div>
            <dt>On board</dt>
            <dd className="host-fm-onboard">{totals.revealed}</dd>
          </div>
        </dl>
        <div className="host-fm-finish">
          <span
            className={`ui-badge ${won ? 'ui-badge--green' : fm.finished ? 'ui-badge--red' : 'ui-badge--gold'}`}
          >
            {won ? (fm.finished ? 'Won!' : 'Goal reached') : fm.finished ? 'Finished · short' : 'In progress'}
          </span>
          {fm.finished ? (
            <button type="button" className="ui-btn ui-btn--sm ui-btn--primary" onClick={() => dispatch({ type: 'FM_EXIT' })}>
              Back to results
            </button>
          ) : (
            <>
              <button
                type="button"
                className={`ui-btn ui-btn--sm${won || allDone ? ' ui-btn--primary' : ''}`}
                onClick={() => dispatch({ type: 'FM_FINISH' })}
              >
                Finish
              </button>
              <button type="button" className="ui-btn ui-btn--sm ui-btn--ghost" onClick={() => dispatch({ type: 'FM_EXIT' })}>
                Back to results
              </button>
            </>
          )}
        </div>
      </header>

      <div className="host-fm-controls">
        <div className="host-seg" role="group" aria-label="Current player">
          {([0, 1] as const).map((p) => (
            <button
              key={p}
              type="button"
              className={`host-seg-btn${player === p ? ' is-active' : ''}${p === 1 && player === 0 && p1Done ? ' is-next' : ''}`}
              aria-pressed={player === p}
              aria-label={`Player ${p + 1}`}
              onClick={() => player !== p && dispatch({ type: 'FM_SET_PLAYER', player: p })}
            >
              P<span className="ui-hide-touch">layer </span>
              {p + 1}
            </button>
          ))}
        </div>
        <FmClock fm={fm} onTimer={onTimer} idle={fm.entries[player].every((e) => e.pointsShown)} />
        <div className="host-fm-tools">
          <button type="button" className="ui-btn ui-btn--sm ui-btn--danger" onClick={() => dispatch({ type: 'FM_DUPLICATE' })}>
            Duplicate <kbd className="ui-kbd">D</kbd>
          </button>
          <button
            type="button"
            className="ui-btn ui-btn--sm"
            onClick={() => dispatch({ type: 'FM_HIDE_FIRST', hide: !fm.hideFirst })}
            title="Player 1's column on the board"
          >
            {fm.hideFirst ? <EyeIcon /> : <EyeOffIcon />}
            <span>
              {fm.hideFirst ? 'Show P1' : 'Hide P1'}
              <span className="ui-hide-touch"> answers</span>
            </span>
          </button>
        </div>
      </div>

      <ol className="host-fm-rows">
        {fm.questions.map((question, q) => (
          <FmRow
            key={question.id + q}
            q={q}
            question={question}
            player={player}
            entry={fm.entries[player][q]}
            reference={player === 1 ? fm.entries[0][q] : null}
            dispatch={dispatch}
            inputRef={(el) => {
              inputs.current[q] = el;
            }}
            onNext={() => focusRow(q + 1)}
          />
        ))}
      </ol>

    </section>
  );
}

interface FmClockProps {
  fm: FastMoneyState;
  /** Nothing left to answer for this player, so starting isn't the obvious next move. */
  idle: boolean;
  onTimer(op: 'start' | 'pause' | 'reset'): void;
}

function FmClock({ fm, idle, onTimer }: FmClockProps) {
  const { timer } = fm;
  const remaining = useTimerRemaining(timer);
  const running = isTimerRunning(timer);
  const secs = Math.ceil(remaining / 1000);
  const pct = timer.durationMs > 0 ? (remaining / timer.durationMs) * 100 : 0;
  const state = remaining <= 0 ? 'is-out' : secs <= 5 ? 'is-low' : '';

  return (
    <div className={`host-clock ${state}`}>
      <div className="host-clock-face" aria-label={`${secs} seconds left`}>
        <span className="host-clock-num">{secs}</span>
        <span className="host-clock-bar">
          <span style={{ width: `${pct}%` }} />
        </span>
      </div>
      <button
        type="button"
        className={`ui-btn ui-btn--sm${running || idle || remaining <= 0 ? '' : ' ui-btn--primary'}`}
        disabled={fm.finished || (!running && remaining <= 0)}
        onClick={() => onTimer(running ? 'pause' : 'start')}
      >
        {running ? 'Pause' : remaining < timer.durationMs ? 'Resume' : 'Start'} <kbd className="ui-kbd">Space</kbd>
      </button>
      <button
        type="button"
        className="ui-btn ui-btn--sm ui-btn--ghost"
        disabled={fm.finished || (!running && remaining === timer.durationMs)}
        onClick={() => onTimer('reset')}
      >
        Reset
      </button>
    </div>
  );
}

interface FmRowProps {
  q: number;
  question: Question;
  player: PlayerIndex;
  entry: FastMoneyEntry;
  reference: FastMoneyEntry | null;
  dispatch(action: Action): void;
  inputRef(el: HTMLInputElement | null): void;
  onNext(): void;
}

function FmRow({ q, question, player, entry, reference, dispatch, inputRef, onNext }: FmRowProps) {
  const suggestion = suggestMatch(entry.text, question.answers);
  const hasText = entry.text.trim() !== '';
  const set = (patch: { text?: string; match?: number | null; points?: number }) =>
    dispatch({ type: 'FM_SET_ENTRY', player, q, ...patch });

  const pick = (match: number | null) => {
    // Clicking a chip on an empty row also fills in the answer, which saves typing.
    if (!hasText && match !== null) set({ text: question.answers[match].text, match });
    else set({ match });
  };

  const revealLabel = !entry.textShown ? 'Show answer' : !entry.pointsShown ? 'Show points' : 'Shown';
  const step = !entry.textShown ? 'is-text' : !entry.pointsShown ? 'is-points' : 'is-done';
  const empty = !hasText && entry.match === null && entry.points === 0;

  return (
    <li className={`host-fm-row ${step}`}>
      <span className="host-fm-num">{q + 1}</span>
      <div className="host-fm-q">
        <p className="host-fm-prompt">{question.prompt}</p>
        <div className="host-chips" role="group" aria-label="Match to a survey answer">
          {question.answers.map((a, i) => (
            <button
              key={i}
              type="button"
              className={`host-chip${entry.match === i ? ' is-match' : ''}${suggestion === i && entry.match !== i ? ' is-suggest' : ''}`}
              aria-pressed={entry.match === i}
              onClick={() => pick(i)}
            >
              {a.text} <b>{a.points}</b>
            </button>
          ))}
          <button
            type="button"
            className={`host-chip host-chip--none${hasText && entry.match === null ? ' is-match' : ''}`}
            aria-pressed={hasText && entry.match === null}
            onClick={() => pick(null)}
          >
            No match
          </button>
        </div>
      </div>
      <div className="host-fm-entry">
        <div className="host-fm-inputs">
          <input
            ref={inputRef}
            className="ui-input host-fm-text"
            placeholder={`Player ${player + 1}'s answer`}
            aria-label={`Question ${q + 1}: Player ${player + 1}'s answer`}
            value={entry.text}
            spellCheck={false}
            autoComplete="off"
            onChange={(e) => set({ text: e.target.value })}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              e.preventDefault();
              if (suggestion !== null && entry.match !== suggestion) set({ match: suggestion });
              onNext();
            }}
          />
          <input
            className="ui-input host-fm-points"
            type="number"
            min={0}
            inputMode="numeric"
            aria-label={`Question ${q + 1}: points`}
            value={entry.points}
            onChange={(e) => {
              const n = Number.parseInt(e.target.value, 10);
              set({ points: Number.isFinite(n) ? Math.max(0, n) : 0 });
            }}
          />
          <button
            type="button"
            className={`ui-btn ui-btn--sm host-fm-reveal ${step}${empty ? ' is-empty' : ''}`}
            disabled={entry.pointsShown}
            onClick={() => dispatch({ type: 'FM_REVEAL', player, q })}
            title={`Reveal on the board (${q + 1})`}
          >
            {entry.pointsShown && <CheckIcon size={14} />}
            {revealLabel}
            {!entry.pointsShown && <kbd className="ui-kbd">{q + 1}</kbd>}
          </button>
        </div>
        {reference && (
          <p className="host-fm-ref">
            <span className="ui-label">P1 said</span>
            {reference.text.trim() ? (
              <>
                <b>{reference.text}</b> · {reference.points}
              </>
            ) : (
              <i>no answer</i>
            )}
          </p>
        )}
      </div>
    </li>
  );
}
