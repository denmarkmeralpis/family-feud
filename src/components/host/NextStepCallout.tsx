import type { NextStep, StepButton } from './nextStep';

interface NextStepCalloutProps {
  step: NextStep;
  onRun(button: StepButton): void;
}

const TONE_LABEL: Record<NextStep['tone'], string> = {
  ready: 'Ready',
  faceoff: 'Face-off',
  play: 'Play',
  steal: 'Steal',
  done: 'Round over',
  over: 'Game over',
  fm: 'Fast Money',
};

export function NextStepCallout({ step, onRun }: NextStepCalloutProps) {
  const buttons = step.primary ? [step.primary, ...step.buttons] : step.buttons;
  return (
    <section className={`host-step host-step--${step.tone}`} aria-live="polite">
      <div className="host-step-copy">
        <span className="host-step-tag">Next · {TONE_LABEL[step.tone]}</span>
        <p className="host-step-text">{step.text}</p>
        {step.sub && <p className="host-step-sub">{step.sub}</p>}
        {step.keys && <p className="host-step-sub ui-hide-touch">{step.keys}</p>}
      </div>
      {buttons.length === 0 && (step.tone === 'play' || step.tone === 'steal') && (
        <div className="host-step-keys ui-hide-touch" aria-hidden="true">
          <span>
            <kbd className="ui-kbd">1</kbd>–<kbd className="ui-kbd">8</kbd> reveal
          </span>
          <span>
            <kbd className="ui-kbd">X</kbd> strike
          </span>
        </div>
      )}
      {buttons.length > 0 && (
        <div className="host-step-actions">
          {buttons.map((b) => (
            <button
              key={b.id}
              type="button"
              data-step={b.id}
              className={`ui-btn ${b.primary ? 'ui-btn--primary ui-btn--lg' : ''} host-step-btn`}
              onClick={() => onRun(b)}
            >
              {b.kbd === '←' && <kbd className="ui-kbd">←</kbd>}
              {b.label}
              {b.kbd && b.kbd !== '←' && <kbd className="ui-kbd">{b.kbd}</kbd>}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
