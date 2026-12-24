import { useState, type KeyboardEvent } from 'react';
import { MAX_TEAM_NAME } from '../../game/config';
import { otherTeam, teamName } from '../../game/selectors';
import type { Action, GameState, TeamIndex } from '../../game/types';
import { ConfirmButton } from './ConfirmButton';

interface TeamCardProps {
  state: GameState;
  team: TeamIndex;
  dispatch(action: Action): void;
}

const QUICK = [-10, -5, 5, 10];

export function TeamCard({ state, team, dispatch }: TeamCardProps) {
  const round = state.screen === 'round' ? state.round : null;
  const phase = round?.phase;
  const isControl = !!round && round.control === team && phase !== 'done';
  const isStealing = !!round && phase === 'steal' && round.control === otherTeam(team);
  const isWinner = !!round && phase === 'done' && round.winner === team;
  const isFm = state.screen === 'fastMoney' && state.fastMoney?.team === team;
  const canPlay = phase === 'faceoff' || phase === 'play';
  const canAward = !!round && phase !== 'done';
  const name = teamName(state, team);

  const status = isControl
    ? { cls: 'ui-badge--gold', text: 'Playing' }
    : isStealing
      ? { cls: 'ui-badge--red', text: 'Stealing' }
      : isWinner
        ? { cls: 'ui-badge--green', text: `Won ${round.awarded}` }
        : isFm
          ? { cls: 'ui-badge--gold', text: 'Fast Money' }
          : null;

  return (
    <section
      className={`ui-card host-team${isControl ? ' is-control' : ''}${isStealing ? ' is-stealing' : ''}${isWinner ? ' is-winner' : ''}`}
      aria-label={`Team ${team + 1}`}
    >
      <div className="host-team-head">
        <span className="ui-label">Team {team + 1}</span>
        {status && <span className={`ui-badge ${status.cls}`}>{status.text}</span>}
      </div>
      <div className="host-team-main">
        <TeamNameInput state={state} team={team} dispatch={dispatch} />
        <span className="host-team-score" aria-label="Score">
          {state.teams[team].score}
        </span>
      </div>
      <ScoreAdjust team={team} dispatch={dispatch} />
      {round && (
        <div className="host-team-actions">
          <button
            type="button"
            className={`ui-btn ui-btn--sm${canPlay && !isControl ? ' host-btn-gold' : ''}`}
            disabled={!canPlay || isControl}
            onClick={() => dispatch({ type: 'SET_CONTROL', team })}
            title={`${name} plays (${team === 0 ? '←' : '→'})`}
          >
            {team === 0 && <kbd className="ui-kbd">←</kbd>}
            {isControl ? 'Playing' : 'Plays'}
            {team === 1 && <kbd className="ui-kbd">→</kbd>}
          </button>
          <ConfirmButton
            className="ui-btn ui-btn--sm"
            disabled={!canAward}
            confirmLabel={`Yes, give ${round.bank}`}
            onConfirm={() => dispatch({ type: 'AWARD', team })}
            title="Award the bank to this team and end the round"
          >
            Give bank ({round.bank})
          </ConfirmButton>
        </div>
      )}
    </section>
  );
}

function TeamNameInput({ state, team, dispatch }: TeamCardProps) {
  // While focused the input shows the draft; otherwise it mirrors the state, so undo shows through.
  const [draft, setDraft] = useState<string | null>(null);
  const stored = state.teams[team].name;

  const commit = () => {
    if (draft === null) return;
    const trimmed = draft.trim() || `Team ${team + 1}`;
    if (trimmed !== stored) dispatch({ type: 'RENAME_TEAM', team, name: trimmed });
    setDraft(null);
  };

  return (
    <input
      className="ui-input host-team-name"
      aria-label={`Team ${team + 1} name`}
      value={draft ?? stored}
      maxLength={MAX_TEAM_NAME}
      spellCheck={false}
      onFocus={() => setDraft(stored)}
      onChange={(e) => {
        setDraft(e.target.value);
        dispatch({ type: 'RENAME_TEAM', team, name: e.target.value });
      }}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
  );
}

function ScoreAdjust({ team, dispatch }: { team: TeamIndex; dispatch(action: Action): void }) {
  const [custom, setCustom] = useState('');
  const amount = Number.parseInt(custom, 10);
  const valid = Number.isFinite(amount) && amount !== 0;

  const apply = (sign: 1 | -1) => {
    if (!valid) return;
    dispatch({ type: 'ADJUST_SCORE', team, delta: sign * amount });
    setCustom('');
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    apply(1);
    // Leave the box so the next shortcut (N, X, …) works right away.
    e.currentTarget.blur();
  };

  return (
    <div className="host-adjust">
      <div className="host-adjust-quick" role="group" aria-label="Adjust score">
        {QUICK.map((d) => (
          <button
            key={d}
            type="button"
            className="ui-btn ui-btn--sm host-adjust-btn"
            onClick={() => dispatch({ type: 'ADJUST_SCORE', team, delta: d })}
          >
            {d > 0 ? `+${d}` : `−${-d}`}
          </button>
        ))}
      </div>
      <div className="host-adjust-custom">
        <input
          className="ui-input host-adjust-input"
          type="number"
          inputMode="numeric"
          placeholder="pts"
          aria-label="Custom amount"
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          onKeyDown={onKey}
        />
        <button type="button" className="ui-btn ui-btn--sm" disabled={!valid} onClick={() => apply(-1)} aria-label="Subtract">
          −
        </button>
        <button type="button" className="ui-btn ui-btn--sm" disabled={!valid} onClick={() => apply(1)} aria-label="Add">
          +
        </button>
      </div>
    </div>
  );
}
