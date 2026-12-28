import { fmTotals, fmWon, leader, multiplierLabel, plannedRounds, teamName } from '../../game/selectors';
import type { GameState } from '../../game/types';

interface GameSummaryProps {
  state: GameState;
  code: string;
  relayOnline: boolean;
  displays: number;
}

/** Main-area content for the title and game-over screens. */
export function GameSummary(props: GameSummaryProps) {
  return props.state.screen === 'title' ? <TitleSummary {...props} /> : <FinalSummary state={props.state} />;
}

/** Where a TV finds this app, or null when this page's address only works on this computer. */
function sharedAddress(): string | null {
  const { hostname, host, pathname } = window.location;
  if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]') return null;
  return host + pathname.replace(/\/(index\.html)?$/, '');
}

function TitleSummary({ state, code, relayOnline, displays }: GameSummaryProps) {
  const { config } = state;
  const planned = plannedRounds(config);
  return (
    <section className="ui-card host-summary">
      <h2 className="host-summary-title">Before you start</h2>
      <ol className="host-checklist">
        <li className={displays > 0 ? 'is-done' : ''}>
          <b>Connect the TV.</b> <TvSteps code={code} relayOnline={relayOnline} />
        </li>
        <li className="ui-hide-touch">
          <b>TV plugged into this computer?</b> Press <kbd className="ui-kbd">B</kbd> instead and drag the board window to
          it. Click it once there to turn on sound and go full screen.
        </li>
        <li className="ui-hide-touch">
          <b>Only one screen?</b> Press <kbd className="ui-kbd">P</kbd> for presentation mode. Shortcuts keep working.
        </li>
        <li>
          <b>Check the team names</b> on the score cards. Select a name to edit it.
        </li>
      </ol>
      <dl className="host-facts">
        <div>
          <dt>Pack</dt>
          <dd>{config.packName}</dd>
        </div>
        <div>
          <dt>Length</dt>
          <dd>
            {planned !== null
              ? `${planned} rounds · ${config.multipliers.map((m) => multiplierLabel(m).toLowerCase()).join(', ')}`
              : `First to ${config.targetScore}`}
          </dd>
        </div>
        <div>
          <dt>Fast Money</dt>
          <dd>
            {config.fastMoney
              ? `On · ${config.fastMoneyTarget} points · ${config.fastMoneySeconds[0]}s / ${config.fastMoneySeconds[1]}s`
              : 'Off'}
          </dd>
        </div>
        <div>
          <dt>Questions</dt>
          <dd>{state.pool.length} for rounds and swaps</dd>
        </div>
      </dl>
    </section>
  );
}

function TvSteps({ code, relayOnline }: { code: string; relayOnline: boolean }) {
  if (!relayOnline) {
    return <>Can’t reach the game server right now, so only the board window on this computer works.</>;
  }
  const address = sharedAddress();
  return (
    <>
      {address ? (
        <>
          In the TV’s browser, open <b className="host-address">{address}</b>
        </>
      ) : (
        <>
          In the TV’s browser, open this device’s network address (<b className="host-address">localhost</b> only works
          here)
        </>
      )}{' '}
      and enter <b className="host-code-inline">{code}</b>
    </>
  );
}

function FinalSummary({ state }: { state: GameState }) {
  const lead = leader(state);
  const fm = state.fastMoney;
  return (
    <section className="ui-card host-summary">
      <h2 className="host-summary-title">Final scores</h2>
      <div className="host-final">
        {([0, 1] as const).map((t) => (
          <div key={t} className={`host-final-team${lead === t ? ' is-winner' : ''}`}>
            <span className="host-final-name">{teamName(state, t)}</span>
            <span className="host-final-score">{state.teams[t].score}</span>
            {lead === t && <span className="ui-badge ui-badge--gold">Winner</span>}
          </div>
        ))}
      </div>
      <p className="ui-muted host-final-note">
        {state.roundsPlayed} {state.roundsPlayed === 1 ? 'round' : 'rounds'} played
        {lead === null && ' · tied'}
      </p>
      {fm && (
        <div className="host-final-fm">
          <span className="ui-label">Fast Money · {teamName(state, fm.team)}</span>
          <span>
            Player 1: {fmTotals(fm).byPlayer[0]} · Player 2: {fmTotals(fm).byPlayer[1]} · On board:{' '}
            <b>{fmTotals(fm).revealed}</b> / {state.config.fastMoneyTarget}
          </span>
          <span className={`ui-badge ${fmWon(state) ? 'ui-badge--green' : 'ui-badge--red'}`}>
            {fmWon(state) ? 'Won' : fm.finished ? 'Short' : 'Unfinished'}
          </span>
        </div>
      )}
    </section>
  );
}
