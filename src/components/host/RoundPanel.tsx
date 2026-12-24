import { canSwapQuestion, multiplierLabel, otherTeam, teamName } from '../../game/selectors';
import type { Action, GameState, Round } from '../../game/types';
import { CheckIcon, EyeIcon, EyeOffIcon, SwapIcon } from './icons';

interface PanelProps {
  state: GameState;
  round: Round;
  dispatch(action: Action): void;
}

/** Question card, answer list and strike/bank column for the main rounds. */
export function RoundPanel({ state, round, dispatch }: PanelProps) {
  return (
    <>
      <QuestionCard state={state} round={round} dispatch={dispatch} />
      <div className="host-round">
        <AnswerList round={round} dispatch={dispatch} />
        <StrikePanel state={state} round={round} dispatch={dispatch} />
      </div>
    </>
  );
}

function QuestionCard({ state, round, dispatch }: PanelProps) {
  const visible = round.questionVisible;
  return (
    <section className="ui-card host-question">
      <div className="host-question-meta">
        <span className="ui-label">Question</span>
        <span className="host-question-info">
          {round.question.answers.length} answers · {multiplierLabel(round.multiplier)}
          {round.multiplier > 1 && ` ×${round.multiplier}`}
        </span>
        <span className={`ui-badge ${visible ? 'ui-badge--gold' : ''} host-question-badge`}>
          {visible ? 'On the board' : 'Hidden from board'}
        </span>
      </div>
      <p className="host-question-prompt">{round.question.prompt}</p>
      <div className="host-question-actions">
        <button
          type="button"
          className={`ui-btn ui-btn--sm${visible ? '' : ' host-btn-gold'}`}
          onClick={() => dispatch({ type: 'TOGGLE_QUESTION' })}
        >
          {visible ? <EyeOffIcon /> : <EyeIcon />}
          {visible ? 'Hide on board' : 'Show on board'}
          <kbd className="ui-kbd">Q</kbd>
        </button>
        <button
          type="button"
          className="ui-btn ui-btn--sm ui-btn--ghost"
          onClick={() => dispatch({ type: 'SWAP_QUESTION' })}
          disabled={!canSwapQuestion(state)}
          title={
            canSwapQuestion(state)
              ? 'Replace this question with the next one from the pack'
              : 'Only before any answer is revealed in the face-off'
          }
        >
          <SwapIcon /> Swap question
        </button>
      </div>
    </section>
  );
}

function AnswerList({ round, dispatch }: Omit<PanelProps, 'state'>) {
  const done = round.phase === 'done';
  return (
    <section className="ui-card host-answers" aria-label="Answers">
      <ol className="host-answer-list">
        {round.question.answers.map((answer, i) => {
          const revealed = round.revealed[i];
          const worth = answer.points * round.multiplier;
          return (
            <li key={i}>
              <button
                type="button"
                className={`host-answer${revealed ? ' is-revealed' : ''}${done && !revealed ? ' is-leftover' : ''}`}
                disabled={revealed}
                onClick={() => dispatch({ type: 'REVEAL', index: i })}
                aria-label={`${revealed ? 'Revealed' : done ? 'Show' : 'Reveal'} answer ${i + 1}: ${answer.text}`}
              >
                <span className="host-answer-num">{i + 1}</span>
                <span className="host-answer-text">{answer.text}</span>
                <span className="host-answer-pts">
                  {answer.points}
                  {round.multiplier > 1 && !revealed && !done && <small>+{worth}</small>}
                </span>
                <span className="host-answer-action">
                  {revealed ? (
                    <>
                      <CheckIcon size={16} />
                      Shown
                    </>
                  ) : (
                    <>
                      <span className="host-answer-eye">
                        <EyeIcon />
                      </span>
                      {done ? 'Show' : 'Reveal'}
                    </>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function StrikePanel({ state, round, dispatch }: PanelProps) {
  const { phase, strikes, control } = round;
  const ctlName = control === null ? 'the playing team' : teamName(state, control);
  const hint =
    phase === 'faceoff'
      ? "Face-off miss — doesn't count toward 3"
      : phase === 'play'
        ? `${strikes} of 3 strikes`
        : phase === 'steal'
          ? `Steal fails → bank goes to ${ctlName}`
          : 'Round over';
  const stealing = phase === 'steal' && control !== null ? teamName(state, otherTeam(control)) : null;

  return (
    <section className="ui-card host-strike-card">
      <button
        type="button"
        className="host-strike"
        disabled={phase === 'done'}
        onClick={() => dispatch({ type: 'STRIKE' })}
        aria-label="Strike"
      >
        <svg className="host-strike-x" width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
          <path d="M14 14 50 50M50 14 14 50" stroke="currentColor" strokeWidth="11" strokeLinecap="round" />
        </svg>
        <span className="host-strike-label">
          Strike <kbd className="ui-kbd">X</kbd>
        </span>
      </button>
      <p className="host-strike-hint">{hint}</p>
      <div className="host-pips" aria-label={`${strikes} strikes`}>
        {[0, 1, 2].map((i) => (
          <span key={i} className={`host-pip${i < strikes ? ' is-on' : ''}`}>
            {i < strikes ? '✕' : ''}
          </span>
        ))}
      </div>
      <div className="host-bank">
        <span className="ui-label">Bank</span>
        <span className="host-bank-value">{round.bank}</span>
        <span className="host-bank-mult">
          ×{round.multiplier} · {multiplierLabel(round.multiplier)}
        </span>
        {stealing && <span className="ui-badge ui-badge--red">{stealing} stealing</span>}
        {phase === 'done' && round.winner !== null && (
          <span className="ui-badge ui-badge--green">
            {teamName(state, round.winner)} +{round.awarded}
          </span>
        )}
      </div>
    </section>
  );
}
