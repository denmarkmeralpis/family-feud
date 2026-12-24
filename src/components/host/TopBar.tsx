import { useEffect, useRef, useState } from 'react';
import type { GameState } from '../../game/types';
import { navigate } from '../../hooks/useHashRoute';
import { ConfirmButton } from './ConfirmButton';
import { MenuIcon, MonitorIcon, PresentIcon, SoundOffIcon, SoundOnIcon, UndoIcon } from './icons';
import { roundLabel } from './nextStep';

interface TopBarProps {
  state: GameState;
  code: string;
  relayOnline: boolean;
  displays: number;
  canUndo: boolean;
  onUndo(): void;
  onOpenBoard(): void;
  onPresent(): void;
  onToggleSound(): void;
  onNewCode(): void;
  onEndGame(): void;
  onHelp(): void;
}

function HostLogo() {
  return (
    <span className="host-logo" aria-label="Family Feud">
      <span>FF</span>
    </span>
  );
}

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent);
export const UNDO_KEY = isMac ? '⌘Z' : 'Ctrl+Z';

export function TopBar(props: TopBarProps) {
  const { state, code, relayOnline, displays } = props;
  const canEnd = state.screen === 'title' || state.screen === 'round';

  return (
    <header className="host-topbar">
      <div className="host-topbar-left">
        <HostLogo />
        <span className="host-round-label">{roundLabel(state)}</span>
        <span
          className={`host-code${relayOnline ? '' : ' is-offline'}`}
          title={
            relayOnline
              ? 'Enter this code on the TV to show the board there'
              : 'Can’t reach the game server, so other devices can’t connect. The board window on this computer still works.'
          }
        >
          <span className="host-code__label">{relayOnline ? 'TV code' : 'TV code · offline'}</span>
          <span className="host-code__value">{code}</span>
        </span>
        {displays > 0 ? (
          <span className="ui-badge ui-badge--green host-board-badge">
            <span className="host-dot host-dot--on" />
            {displays === 1 ? 'Board' : `${displays} boards`}
            <span className="ui-hide-touch">connected</span>
          </span>
        ) : (
          <span className="ui-badge host-board-badge" title="Enter the code on the TV, or open the board window (B)">
            <span className="host-dot" /> No board
            {state.soundOn && <span className="ui-hide-touch">— sound plays here</span>}
          </span>
        )}
      </div>
      <div className="host-topbar-actions">
        <button type="button" className="ui-btn ui-btn--sm ui-hide-touch" onClick={props.onOpenBoard} title="Open board window (B)">
          <MonitorIcon /> <span className="host-hide-narrow">Board window</span> <kbd className="ui-kbd">B</kbd>
        </button>
        <button type="button" className="ui-btn ui-btn--sm ui-hide-touch" onClick={props.onPresent} title="Presentation mode (P)">
          <PresentIcon /> <span className="host-hide-narrow">Present</span> <kbd className="ui-kbd">P</kbd>
        </button>
        <button
          type="button"
          className="ui-btn ui-btn--sm"
          onClick={props.onUndo}
          disabled={!props.canUndo}
          title={`Undo (${UNDO_KEY} or U)`}
          aria-label="Undo"
        >
          <UndoIcon /> <span className="ui-hide-touch">Undo</span> <kbd className="ui-kbd">{UNDO_KEY}</kbd>
        </button>
        <button
          type="button"
          className={`ui-btn ui-btn--sm ui-hide-touch host-sound${state.soundOn ? '' : ' is-off'}`}
          onClick={props.onToggleSound}
          aria-pressed={state.soundOn}
          aria-label={state.soundOn ? 'Sound on' : 'Sound off'}
          title="Sound on/off (M)"
        >
          {state.soundOn ? <SoundOnIcon /> : <SoundOffIcon />}
          <span className="host-hide-narrow">{state.soundOn ? 'Sound on' : 'Sound off'}</span>
          <kbd className="ui-kbd">M</kbd>
        </button>
        <Menu
          canEnd={canEnd}
          soundOn={state.soundOn}
          onToggleSound={props.onToggleSound}
          onNewCode={props.onNewCode}
          onEndGame={props.onEndGame}
          onHelp={props.onHelp}
        />
      </div>
    </header>
  );
}

interface MenuProps {
  canEnd: boolean;
  soundOn: boolean;
  onToggleSound(): void;
  onNewCode(): void;
  onEndGame(): void;
  onHelp(): void;
}

function Menu({ canEnd, soundOn, onToggleSound, onNewCode, onEndGame, onHelp }: MenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const go = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };

  return (
    <div className="host-menu" ref={ref}>
      <button
        type="button"
        className="ui-btn ui-btn--sm"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        aria-label="Menu"
        title="Menu"
      >
        <MenuIcon /> <span className="host-hide-narrow">Menu</span>
      </button>
      {open && (
        <div className="host-menu-list" role="menu">
          <button type="button" role="menuitem" className="host-menu-touch" onClick={go(onToggleSound)}>
            {soundOn ? 'Turn sound off' : 'Turn sound on'}
          </button>
          <button type="button" role="menuitem" onClick={go(() => navigate('setup'))}>
            New game
            <span className="host-menu-hint">Back to setup; this game stays saved</span>
          </button>
          <button type="button" role="menuitem" onClick={go(() => navigate('editor'))}>
            Question packs
          </button>
          <ConfirmButton confirmLabel="Click again to change the code" onConfirm={go(onNewCode)}>
            New TV code
            <span className="host-menu-hint">Disconnects every display until it enters the new one</span>
          </ConfirmButton>
          <button type="button" role="menuitem" className="ui-hide-touch" onClick={go(onHelp)}>
            Keyboard shortcuts <kbd className="ui-kbd">?</kbd>
          </button>
          {canEnd && (
            <>
              <hr />
              <ConfirmButton
                className="host-menu-danger"
                confirmLabel="Click again to end the game"
                onConfirm={go(onEndGame)}
              >
                End game now
                <span className="host-menu-hint">Skips remaining rounds; the bank is not awarded</span>
              </ConfirmButton>
            </>
          )}
        </div>
      )}
    </div>
  );
}
