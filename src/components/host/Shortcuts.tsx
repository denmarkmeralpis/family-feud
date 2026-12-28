import { useEffect, useRef, useState } from 'react';
import { ChevronIcon, KeyboardIcon } from './icons';

interface Shortcut {
  keys: string[];
  label: string;
}

const ROUND_KEYS: Shortcut[] = [
  { keys: ['N'], label: 'Next step' },
  { keys: ['1', '–', '8'], label: 'Reveal answer' },
  { keys: ['X'], label: 'Strike' },
  { keys: ['Q'], label: 'Show / hide question' },
  { keys: ['←', '→'], label: 'Team 1 / Team 2 plays' },
];

const FAST_MONEY_KEYS: Shortcut[] = [
  { keys: ['Space'], label: 'Start / pause clock' },
  { keys: ['1', '–', '5'], label: 'Reveal row (answer, then points)' },
  { keys: ['D'], label: 'Duplicate buzzer' },
  { keys: ['Enter'], label: 'In an answer box: accept match, next row' },
];

const LEGEND_GENERAL_KEYS: Shortcut[] = [
  { keys: ['U'], label: 'Undo (or ⌘/Ctrl Z)' },
  { keys: ['P'], label: 'Presentation mode' },
  { keys: ['B'], label: 'Open board window' },
  { keys: ['M'], label: 'Sound on / off' },
];

const GENERAL_KEYS: Shortcut[] = [
  { keys: ['⌘/Ctrl', 'Z'], label: 'Undo' },
  { keys: ['U'], label: 'Undo' },
  { keys: ['P'], label: 'Presentation mode' },
  { keys: ['B'], label: 'Open board window' },
  { keys: ['M'], label: 'Sound on / off' },
  { keys: ['?'], label: 'All shortcuts' },
  { keys: ['Esc'], label: 'Leave a text box / close' },
];

function Keys({ keys }: { keys: string[] }) {
  return (
    <span className="host-keys-combo">
      {keys.map((k, i) =>
        k === '–' ? (
          <span key={i} className="host-keys-dash">
            –
          </span>
        ) : (
          <kbd key={i} className="ui-kbd">
            {k}
          </kbd>
        ),
      )}
    </span>
  );
}

function KeyList({ items }: { items: Shortcut[] }) {
  return (
    <dl className="host-keys-list">
      {items.map((s) => (
        <div key={s.label + s.keys.join('')} className="host-keys-row">
          <dt>
            <Keys keys={s.keys} />
          </dt>
          <dd>{s.label}</dd>
        </div>
      ))}
    </dl>
  );
}

const LEGEND_KEY = 'ff.host.legendOpen';

function readOpen(): boolean {
  try {
    return localStorage.getItem(LEGEND_KEY) !== '0';
  } catch {
    return true;
  }
}

/** Collapsible legend shown in the side column; contents follow the current screen. */
export function ShortcutsLegend({ fastMoney, onHelp }: { fastMoney: boolean; onHelp(): void }) {
  const [open, setOpen] = useState(readOpen);
  const toggle = () => {
    setOpen((o) => {
      try {
        localStorage.setItem(LEGEND_KEY, o ? '0' : '1');
      } catch {
        // Per-viewer convenience only.
      }
      return !o;
    });
  };
  return (
    <section className="ui-card host-legend ui-hide-touch">
      <button type="button" className="host-legend-toggle" aria-expanded={open} onClick={toggle}>
        <KeyboardIcon />
        <span>Keyboard shortcuts</span>
        <ChevronIcon open={open} />
      </button>
      {open && (
        <div className="host-legend-body">
          <KeyList items={fastMoney ? FAST_MONEY_KEYS : ROUND_KEYS} />
          <KeyList items={LEGEND_GENERAL_KEYS} />
          <button type="button" className="ui-btn ui-btn--ghost ui-btn--sm host-legend-more" onClick={onHelp}>
            All shortcuts <kbd className="ui-kbd">?</kbd>
          </button>
        </div>
      )}
    </section>
  );
}

export function HelpOverlay({ onClose }: { onClose(): void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => closeRef.current?.focus(), []);
  return (
    <div className="host-overlay" role="presentation" onClick={onClose}>
      <div
        className="ui-card host-help"
        role="dialog"
        aria-modal="true"
        aria-labelledby="host-help-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="host-help-head">
          <h2 id="host-help-title">Keyboard shortcuts</h2>
          <button ref={closeRef} type="button" className="ui-btn ui-btn--ghost ui-btn--sm" onClick={onClose}>
            Close <kbd className="ui-kbd">Esc</kbd>
          </button>
        </header>
        <div className="host-help-grid">
          <section>
            <h3 className="ui-label">Main rounds</h3>
            <KeyList items={ROUND_KEYS} />
          </section>
          <section>
            <h3 className="ui-label">Fast Money</h3>
            <KeyList items={FAST_MONEY_KEYS} />
          </section>
          <section>
            <h3 className="ui-label">Anytime</h3>
            <KeyList items={GENERAL_KEYS} />
          </section>
        </div>
        <p className="host-help-note ui-muted">
          Shortcuts pause while you type in a box. Press Esc to leave the box. Every action can be undone.
        </p>
      </div>
    </div>
  );
}
