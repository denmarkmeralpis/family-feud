// OWNER: setup agent (PLAN.md §9).
import { useEffect, useMemo, useState } from 'react';
import { unlockAudio } from '../audio/sfx';
import { HeroLogo } from '../components/setup/HeroLogo';
import { HowToHost } from '../components/setup/HowToHost';
import { InstallApp } from '../components/setup/InstallApp';
import { JoinForm } from '../components/setup/JoinForm';
import { ResumeCard } from '../components/setup/ResumeCard';
import {
  DEFAULT_PREFS,
  FM_SECONDS_RANGE,
  FM_TARGET_RANGE,
  loadSetupPrefs,
  saveSetupPrefs,
  type SetupPrefs,
} from '../components/setup/setupPrefs';
import '../components/setup/setup.css';
import { allPacks, playablePack, playableQuestionCount } from '../data/packStorage';
import { createGame } from '../game/createGame';
import {
  DEFAULT_CONFIG,
  FAST_MONEY_QUESTION_COUNT,
  LENGTH_PRESETS,
  MAX_TEAM_NAME,
  requiredQuestions,
} from '../game/config';
import type { GameConfig } from '../game/types';
import { navigate } from '../hooks/useHashRoute';
import { useGame } from '../sync/GameContext';

interface Draft {
  teamNames: [string, string];
  presetId: string;
  packId: string;
  fastMoney: boolean;
  /** Kept as typed so a field can be cleared and retyped. */
  fmTarget: string;
  fmSeconds: [string, string];
}

function toDraft(p: SetupPrefs): Draft {
  return {
    teamNames: p.teamNames,
    presetId: p.presetId,
    packId: p.packId,
    fastMoney: p.fastMoney,
    fmTarget: String(p.fastMoneyTarget),
    fmSeconds: [String(p.fastMoneySeconds[0]), String(p.fastMoneySeconds[1])],
  };
}

/** Whole number in [min, max], or null. */
function parseIntIn(text: string, min: number, max: number): number | null {
  if (!/^\s*\d+\s*$/.test(text)) return null;
  const n = Number(text);
  return n >= min && n <= max ? n : null;
}

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

function editPacksLink(packId?: string) {
  return packId ? `#/editor?pack=${encodeURIComponent(packId)}` : '#/editor';
}

export function SetupScreen() {
  const { state, newGame, clearGame } = useGame();
  const packs = useMemo(() => allPacks(), []);
  const playable = useMemo(() => new Map(packs.map((p) => [p.id, playableQuestionCount(p)])), [packs]);
  const [remembered] = useState(() => loadSetupPrefs());
  const [draft, setDraft] = useState<Draft>(() => toDraft(remembered ?? DEFAULT_PREFS));
  const patch = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }));

  const preset = LENGTH_PRESETS.find((p) => p.id === draft.presetId) ?? LENGTH_PRESETS[0];
  const pack = packs.find((p) => p.id === draft.packId) ?? packs[0] ?? null;
  const fmTarget = parseIntIn(draft.fmTarget, FM_TARGET_RANGE.min, FM_TARGET_RANGE.max);
  const fmSec1 = parseIntIn(draft.fmSeconds[0], FM_SECONDS_RANGE.min, FM_SECONDS_RANGE.max);
  const fmSec2 = parseIntIn(draft.fmSeconds[1], FM_SECONDS_RANGE.min, FM_SECONDS_RANGE.max);

  const config: GameConfig = {
    teamNames: [draft.teamNames[0].trim() || 'Team 1', draft.teamNames[1].trim() || 'Team 2'],
    mode: preset.mode,
    multipliers: [...preset.multipliers],
    targetScore: preset.mode === 'target' ? preset.targetScore : DEFAULT_CONFIG.targetScore,
    fastMoney: draft.fastMoney,
    fastMoneyTarget: fmTarget ?? DEFAULT_PREFS.fastMoneyTarget,
    fastMoneySeconds: [fmSec1 ?? DEFAULT_PREFS.fastMoneySeconds[0], fmSec2 ?? DEFAULT_PREFS.fastMoneySeconds[1]],
    packId: pack?.id ?? '',
    packName: pack?.name ?? '',
  };

  const needed = requiredQuestions(config);
  const available = pack ? (playable.get(pack.id) ?? 0) : 0;
  const fmInvalid = draft.fastMoney && (fmTarget === null || fmSec1 === null || fmSec2 === null);
  const roundsLabel = preset.mode === 'rounds' ? plural(preset.multipliers.length, 'round') : `first to ${preset.targetScore}`;

  let packError: string | null = null;
  if (!pack) packError = 'There are no question packs yet. Create one in the editor first.';
  else if (available < needed) {
    const parts = preset.mode === 'rounds' ? roundsLabel : 'up to 6 rounds';
    packError =
      `${pack.name} has ${plural(available, 'playable question')}, and this game needs ${needed} ` +
      `(${parts}${draft.fastMoney ? ` + ${FAST_MONEY_QUESTION_COUNT} for Fast Money` : ''}). ` +
      'Pick a shorter game, turn off Fast Money, or add questions in the editor.';
  }
  const canStart = !!pack && !packError && !fmInvalid;

  useEffect(() => {
    saveSetupPrefs({
      teamNames: draft.teamNames,
      presetId: draft.presetId,
      packId: draft.packId,
      fastMoney: draft.fastMoney,
      fastMoneyTarget: fmTarget ?? DEFAULT_PREFS.fastMoneyTarget,
      fastMoneySeconds: [fmSec1 ?? DEFAULT_PREFS.fastMoneySeconds[0], fmSec2 ?? DEFAULT_PREFS.fastMoneySeconds[1]],
    });
  }, [draft, fmTarget, fmSec1, fmSec2]);

  function start() {
    if (!canStart || !pack) return;
    // Starting is a user gesture, so it's a good moment to allow audio for the host window.
    unlockAudio().catch(() => {});
    newGame(createGame(config, playablePack(pack)));
    navigate('host');
  }

  const setTeam = (i: 0 | 1, name: string) =>
    setDraft((d) => {
      const teamNames: [string, string] = [...d.teamNames];
      teamNames[i] = name;
      return { ...d, teamNames };
    });
  const setSeconds = (i: 0 | 1, value: string) =>
    setDraft((d) => {
      const fmSeconds: [string, string] = [...d.fmSeconds];
      fmSeconds[i] = value;
      return { ...d, fmSeconds };
    });

  return (
    <div className="setup-screen">
      <header className="setup-hero">
        <HeroLogo width={250} className="setup-hero__logo" />
        <p className="setup-hero__tagline">Host a Family Feud night on any TV. No accounts, no installs.</p>
      </header>

      <main className="setup-content">
        <section className="ui-card setup-tv" aria-labelledby="setup-tv-title">
          <div>
            <h2 id="setup-tv-title" className="setup-tv__title">
              Is this the TV?
            </h2>
            <p className="ui-muted setup-tv__text">Enter the host’s code and this device shows the game board.</p>
          </div>
          <JoinForm />
        </section>

        {state && (
          <ResumeCard state={state} onResume={() => navigate('host')} onDiscard={clearGame} />
        )}

        <div className="setup-layout">
          <div className="setup-form">
            <section className="ui-card setup-section" aria-labelledby="setup-teams">
              <h2 id="setup-teams" className="setup-section__title">
                <span className="setup-step">1</span> Teams
              </h2>
              <div className="setup-teams">
                {([0, 1] as const).map((i) => (
                  <label key={i} className="ui-field setup-teams__field">
                    <span className="ui-label">Team {i + 1}</span>
                    <input
                      className="ui-input setup-teams__input"
                      value={draft.teamNames[i]}
                      maxLength={MAX_TEAM_NAME}
                      placeholder={i === 0 ? 'e.g. The Santos' : 'e.g. The Reyes'}
                      onChange={(e) => setTeam(i, e.target.value)}
                      onBlur={(e) => setTeam(i, e.target.value.trim())}
                      autoComplete="off"
                    />
                  </label>
                ))}
                <span className="setup-teams__vs" aria-hidden="true">
                  VS
                </span>
              </div>
            </section>

            <fieldset className="ui-card setup-section">
              <legend className="setup-section__title">
                <span className="setup-step">2</span> Game length
              </legend>
              <div className="setup-choices setup-choices--length">
                {LENGTH_PRESETS.map((p) => (
                  <label key={p.id} className={`setup-choice${p.id === preset.id ? ' is-selected' : ''}`}>
                    <input
                      type="radio"
                      name="setup-length"
                      className="setup-choice__input"
                      checked={p.id === preset.id}
                      onChange={() => patch({ presetId: p.id })}
                    />
                    <span className="setup-choice__title">{p.label}</span>
                    <span className="setup-choice__desc">{p.description}</span>
                    <span className="setup-ramp" aria-hidden="true">
                      {p.multipliers.map((m, i) => (
                        <span
                          key={i}
                          className={`setup-ramp__bar setup-ramp__bar--x${Math.min(m, 3)}`}
                          title={`Round ${i + 1}: ×${m}`}
                        >
                          {m > 1 ? m : ''}
                        </span>
                      ))}
                      {p.mode === 'target' && <span className="setup-ramp__more">…</span>}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="ui-card setup-section">
              <legend className="setup-section__title">
                <span className="setup-step">3</span> Question pack
                {packs.length > 0 && (
                  <a className="setup-section__action" href={editPacksLink()}>
                    + Make your own or import
                  </a>
                )}
              </legend>
              {packs.length === 0 ? (
                <div className="setup-empty">
                  <p>No question packs yet.</p>
                  <a className="ui-btn ui-btn--primary" href="#/editor">
                    Create a pack
                  </a>
                </div>
              ) : (
                <div className="setup-choices setup-choices--packs">
                  {packs.map((p) => {
                    const count = playable.get(p.id) ?? 0;
                    const short = count < needed;
                    return (
                      <label key={p.id} className={`setup-choice${p.id === pack?.id ? ' is-selected' : ''}`}>
                        <input
                          type="radio"
                          name="setup-pack"
                          className="setup-choice__input"
                          checked={p.id === pack?.id}
                          onChange={() => patch({ packId: p.id })}
                        />
                        <span className="setup-choice__head">
                          <span className="setup-choice__title">{p.name || 'Untitled pack'}</span>
                          {!p.builtIn && <span className="ui-badge ui-badge--gold setup-choice__badge">Custom</span>}
                        </span>
                        {p.description && <span className="setup-choice__desc setup-choice__desc--clamp">{p.description}</span>}
                        <span className={`setup-choice__count${short ? ' is-short' : ''}`}>
                          {plural(count, 'playable question')}
                          {short && <span className="setup-choice__short"> · too few for this game</span>}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </fieldset>

            <section className="ui-card setup-section" aria-labelledby="setup-fm">
              <h2 id="setup-fm" className="setup-section__title">
                <span className="setup-step">4</span> Fast Money
              </h2>
              <label className="setup-switch">
                <input
                  type="checkbox"
                  role="switch"
                  className="setup-switch__input"
                  checked={draft.fastMoney}
                  onChange={(e) => patch({ fastMoney: e.target.checked })}
                />
                <span className="setup-switch__track" aria-hidden="true">
                  <span className="setup-switch__thumb" />
                </span>
                <span className="setup-switch__text">
                  <span className="setup-switch__label">Play the Fast Money bonus round</span>
                  <span className="ui-muted setup-switch__desc">
                    After the main game, two players from one team answer {FAST_MONEY_QUESTION_COUNT} quick questions
                    against the clock.
                  </span>
                </span>
              </label>

              <details className="setup-advanced">
                <summary>Advanced</summary>
                <div className="setup-advanced__fields">
                  <NumberField
                    label="Goal"
                    unit="points"
                    value={draft.fmTarget}
                    invalid={fmTarget === null}
                    disabled={!draft.fastMoney}
                    range={FM_TARGET_RANGE}
                    onChange={(v) => patch({ fmTarget: v })}
                  />
                  <NumberField
                    label="Player 1"
                    unit="seconds"
                    value={draft.fmSeconds[0]}
                    invalid={fmSec1 === null}
                    disabled={!draft.fastMoney}
                    range={FM_SECONDS_RANGE}
                    onChange={(v) => setSeconds(0, v)}
                  />
                  <NumberField
                    label="Player 2"
                    unit="seconds"
                    value={draft.fmSeconds[1]}
                    invalid={fmSec2 === null}
                    disabled={!draft.fastMoney}
                    range={FM_SECONDS_RANGE}
                    onChange={(v) => setSeconds(1, v)}
                  />
                </div>
                {fmInvalid && (
                  <p className="setup-error" role="alert">
                    Use a goal from {FM_TARGET_RANGE.min} to {FM_TARGET_RANGE.max} points and timers from{' '}
                    {FM_SECONDS_RANGE.min} to {FM_SECONDS_RANGE.max} seconds.
                  </p>
                )}
              </details>
            </section>
          </div>

          <aside className="setup-aside">
            <section className="ui-card setup-start" aria-labelledby="setup-start-title">
              <h2 id="setup-start-title" className="setup-start__title">
                Ready to play?
              </h2>
              <dl className="setup-summary">
                <div>
                  <dt>Teams</dt>
                  <dd>
                    {config.teamNames[0]} <span className="ui-muted">vs</span> {config.teamNames[1]}
                  </dd>
                </div>
                <div>
                  <dt>Length</dt>
                  <dd>
                    {preset.label} · {roundsLabel}
                  </dd>
                </div>
                <div>
                  <dt>Fast Money</dt>
                  <dd>{draft.fastMoney ? `On · goal ${config.fastMoneyTarget}` : 'Off'}</dd>
                </div>
                <div>
                  <dt>Questions</dt>
                  <dd className={packError ? 'setup-summary__bad' : undefined}>
                    {pack ? `${needed} needed · ${available} in ${pack.name}` : 'No pack'}
                  </dd>
                </div>
              </dl>

              {packError && (
                <p className="setup-error" role="alert">
                  {packError}
                </p>
              )}
              {fmInvalid && !packError && (
                <p className="setup-error" role="alert">
                  Check the Fast Money goal and timers under Advanced.
                </p>
              )}

              <button
                type="button"
                className="ui-btn ui-btn--primary ui-btn--lg setup-start__btn"
                disabled={!canStart}
                onClick={start}
              >
                Start game
              </button>
              {state && canStart && (
                <p className="setup-start__note ui-muted">This replaces the game in progress.</p>
              )}
            </section>

            <nav className="setup-links" aria-label="More">
              <a className="ui-btn setup-links__btn" href={editPacksLink(pack?.builtIn ? undefined : pack?.id)}>
                Edit question packs
              </a>
              <InstallApp />
            </nav>
          </aside>
        </div>

        <HowToHost defaultOpen={!remembered} />
      </main>
    </div>
  );
}

function NumberField(props: {
  label: string;
  unit: string;
  value: string;
  invalid: boolean;
  disabled: boolean;
  range: { min: number; max: number };
  onChange(value: string): void;
}) {
  const { label, unit, value, invalid, disabled, range, onChange } = props;
  return (
    <label className="ui-field setup-number">
      <span className="ui-label">{label}</span>
      <span className="setup-number__row">
        <input
          className={`ui-input setup-number__input${invalid && !disabled ? ' ui-input--invalid' : ''}`}
          type="number"
          inputMode="numeric"
          min={range.min}
          max={range.max}
          step={1}
          value={value}
          disabled={disabled}
          aria-invalid={invalid && !disabled}
          onChange={(e) => onChange(e.target.value)}
        />
        <span className="ui-muted">{unit}</span>
      </span>
    </label>
  );
}
