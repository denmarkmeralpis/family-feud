const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

const SHORTCUTS: [keys: string[], action: string][] = [
  [['1', '–', '8'], 'Reveal answer 1–8'],
  [['X'], 'Strike (wrong answer)'],
  [['Q'], 'Show or hide the question'],
  [['←', '→'], 'Team 1 / Team 2 plays'],
  [['N'], 'Next step (start round, next round…)'],
  [[isMac ? '⌘' : 'Ctrl', 'Z'], 'Undo (or U)'],
  [['P'], 'Presentation mode'],
  [['B'], 'Open board window'],
  [['M'], 'Sound on/off'],
  [['Space'], 'Fast Money timer start/pause'],
];

export function HowToHost({ defaultOpen }: { defaultOpen: boolean }) {
  return (
    <details className="setup-howto" open={defaultOpen}>
      <summary className="setup-howto__summary">
        <span className="setup-howto__title">How to host</span>
        <span className="ui-muted setup-howto__hint">Screens, shortcuts and the rules in two minutes</span>
      </summary>

      <div className="setup-howto__grid">
        <section className="setup-howto__block">
          <h3>TV with its own browser</h3>
          <ol>
            <li>Start a game here. This device becomes your control panel, with the answers.</li>
            <li>Open this same address in the browser on the TV, or on a device plugged into it.</li>
            <li>
              Enter the 4-letter code from the top of your host screen and press <strong>Connect</strong>.
            </li>
          </ol>
          <p className="ui-muted setup-howto__after">You can connect more than one display with the same code.</p>
          <p className="ui-muted">Made a mistake? Everything can be undone, and a refresh never loses the game.</p>
        </section>

        <section className="setup-howto__block ui-hide-touch">
          <h3>TV plugged into this laptop</h3>
          <ol>
            <li>
              On the host screen, click <strong>Board window</strong> (or press <kbd className="ui-kbd">B</kbd>).
            </li>
            <li>Drag the new window onto the TV or projector.</li>
            <li>Click the board once: that turns on sound and goes full screen.</li>
          </ol>
        </section>

        <section className="setup-howto__block ui-hide-touch">
          <h3>One screen</h3>
          <p>
            Press <kbd className="ui-kbd">P</kbd> on the host screen for presentation mode. The board fills the window
            and every shortcut keeps working, so you can run the show from the keyboard.
          </p>
          <p>
            Press <kbd className="ui-kbd">P</kbd> or <kbd className="ui-kbd">Esc</kbd> to get your controls back.
          </p>
        </section>

        <section className="setup-howto__block ui-hide-touch">
          <h3>Keyboard shortcuts</h3>
          <dl className="setup-howto__keys">
            {SHORTCUTS.map(([keys, action]) => (
              <div key={action} className="setup-howto__key">
                <dt>
                  {keys.map((k, i) =>
                    k === '–' ? (
                      <span key={i}>–</span>
                    ) : (
                      <kbd key={i} className="ui-kbd">
                        {k}
                      </kbd>
                    ),
                  )}
                </dt>
                <dd>{action}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="setup-howto__block setup-howto__block--wide">
          <h3>Rules in brief</h3>
          <ul>
            <li>
              <strong>Face-off.</strong> One player from each team buzzes in. Reveal or strike their answers, then
              pick which team plays.
            </li>
            <li>
              <strong>Play.</strong> The team guesses until every answer is up (they win the bank) or they get three
              strikes.
            </li>
            <li>
              <strong>Steal.</strong> The other team gets one guess. Right, and they steal the bank. Wrong, and it goes
              to the playing team.
            </li>
            <li>
              <strong>Points.</strong> Tiles show the survey count; double and triple rounds multiply the bank.
            </li>
            <li>
              <strong>Fast Money.</strong> Two players, five questions, 20 and 25 seconds. Reach the goal to win.
            </li>
          </ul>
        </section>
      </div>
    </details>
  );
}
