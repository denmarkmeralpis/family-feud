import { useState } from 'react';
import { multiplierLabel, plannedRounds, teamName } from '../../game/selectors';
import type { GameState } from '../../game/types';

const PHASE_LABEL = { faceoff: 'face-off', play: 'in play', steal: 'steal', done: 'round over' } as const;

function progress(state: GameState): string {
  switch (state.screen) {
    case 'title':
      return 'Not started yet';
    case 'gameOver':
      return 'Game over';
    case 'fastMoney':
      return 'Fast Money';
    case 'round': {
      const round = state.round;
      if (!round) return 'In progress';
      const planned = plannedRounds(state.config);
      const of = planned ? ` of ${planned}` : ` · first to ${state.config.targetScore}`;
      return `Round ${round.number}${of} · ${multiplierLabel(round.multiplier)} · ${PHASE_LABEL[round.phase]}`;
    }
  }
}

export function ResumeCard({ state, onResume, onDiscard }: { state: GameState; onResume(): void; onDiscard(): void }) {
  const [confirming, setConfirming] = useState(false);

  return (
    <section className="ui-card setup-resume" aria-labelledby="setup-resume-title">
      <div className="setup-resume__info">
        <h2 id="setup-resume-title" className="setup-resume__title">
          <span className="ui-badge ui-badge--gold">Saved game</span>
          <span className="setup-resume__progress">{progress(state)}</span>
        </h2>
        <p className="setup-resume__score">
          <span className="setup-resume__team">{teamName(state, 0)}</span>
          <span className="setup-resume__points">{state.teams[0].score}</span>
          <span className="setup-resume__dash" aria-hidden="true">
            –
          </span>
          <span className="setup-resume__points">{state.teams[1].score}</span>
          <span className="setup-resume__team">{teamName(state, 1)}</span>
        </p>
        <p className="setup-resume__pack ui-muted">{state.config.packName} pack</p>
      </div>
      <div className="setup-resume__actions">
        {confirming ? (
          <>
            <span className="setup-resume__confirm">Discard this game? This can’t be undone.</span>
            <button type="button" className="ui-btn ui-btn--danger" onClick={onDiscard}>
              Discard game
            </button>
            <button type="button" className="ui-btn ui-btn--ghost" onClick={() => setConfirming(false)} autoFocus>
              Keep it
            </button>
          </>
        ) : (
          <>
            <button type="button" className="ui-btn ui-btn--primary ui-btn--lg" onClick={onResume}>
              Resume game
            </button>
            <button type="button" className="ui-btn ui-btn--ghost" onClick={() => setConfirming(true)}>
              Discard
            </button>
          </>
        )}
      </div>
    </section>
  );
}
