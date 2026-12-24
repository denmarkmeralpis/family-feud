// OWNER: host agent (PLAN.md §9).
import { useEffect, useEffectEvent, useState } from 'react';
import { isAudioUnlocked, unlockAudio, useFxPlayer } from '../audio/sfx';
import { Board } from '../components/board/Board';
import { FastMoneyPanel } from '../components/host/FastMoneyPanel';
import { GameSummary } from '../components/host/GameSummary';
import { NextStepCallout } from '../components/host/NextStepCallout';
import { getNextStep, type StepCommand } from '../components/host/nextStep';
import { RoundPanel } from '../components/host/RoundPanel';
import { HelpOverlay, ShortcutsLegend } from '../components/host/Shortcuts';
import { TeamCard } from '../components/host/TeamCard';
import { TopBar } from '../components/host/TopBar';
import { useTimeUp } from '../components/host/useFastMoneyClock';
import '../components/host/host.css';
import { isTimerRunning } from '../game/selectors';
import type { GameState } from '../game/types';
import { navigate, redirect, routeUrl } from '../hooks/useHashRoute';
import { useWakeLock } from '../hooks/useWakeLock';
import { useGame } from '../sync/GameContext';
import type { HostGame } from '../sync/useHostGame';

export function HostScreen() {
  const game = useGame();
  const { state, code, displays } = game;

  useFxPlayer(state?.fx, !!state && state.soundOn && displays === 0);
  useUnlockAudioOnGesture();

  // The installed app always opens here, with or without a game.
  const ready = !!state && !!code;
  useEffect(() => {
    if (!ready) redirect('setup');
  }, [ready]);

  if (!state || !code) return null;
  return <HostConsole game={game} state={state} code={code} />;
}

function HostConsole({ game, state, code }: { game: HostGame; state: GameState; code: string }) {
  const { dispatch, displays, relayOnline } = game;
  const [presenting, setPresenting] = useState(false);
  const [help, setHelp] = useState(false);
  const step = getNextStep(state);
  const fm = state.screen === 'fastMoney' ? state.fastMoney : null;

  // A new round or screen starts with the next step and the question, which are at the top.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [state.screen, state.round?.number]);

  useTimeUp(fm?.timer, dispatch);
  useWakeLock();

  const timer = (op: 'start' | 'pause' | 'reset') => dispatch({ type: 'FM_TIMER', op, now: Date.now() });
  const run = (command: StepCommand) => {
    if (command.kind === 'dispatch') dispatch(command.action);
    else if (command.kind === 'navigate') navigate(command.route);
    else timer(command.op);
  };
  const openBoard = () => {
    window.open(routeUrl('board', { code }), 'ff-board', 'popup,width=1280,height=720');
  };

  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    const target = e.target instanceof HTMLElement ? e.target : null;
    const typing = !!target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

    if (e.key === 'Escape') {
      if (help) setHelp(false);
      else if (presenting) setPresenting(false);
      else if (typing) target.blur();
      return;
    }
    if (typing) return;
    if (e.metaKey || e.ctrlKey) {
      if (e.key.toLowerCase() === 'z' && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        game.undo();
      }
      return;
    }
    if (e.altKey || e.repeat) return;
    if (e.key === '?') {
      e.preventDefault();
      setHelp((h) => !h);
      return;
    }
    if (help) return;

    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const digit = /^[1-9]$/.test(key) ? Number(key) - 1 : -1;
    let handled = true;

    if (digit >= 0) {
      if (state.screen === 'round' && state.round && digit < state.round.question.answers.length) {
        dispatch({ type: 'REVEAL', index: digit });
      } else if (fm && digit < fm.questions.length) {
        dispatch({ type: 'FM_REVEAL', player: fm.player, q: digit });
      } else handled = false;
    } else {
      switch (key) {
        case 'n':
          if (step.primary) run(step.primary.command);
          break;
        case 'x':
          dispatch({ type: 'STRIKE' });
          break;
        case 'q':
          dispatch({ type: 'TOGGLE_QUESTION' });
          break;
        case 'ArrowLeft':
        case 'ArrowRight':
          if (step.arrows) dispatch(step.arrows[key === 'ArrowLeft' ? 0 : 1]);
          break;
        case 'u':
          game.undo();
          break;
        case 'p':
          setPresenting((p) => !p);
          break;
        case 'b':
          openBoard();
          break;
        case 'm':
          dispatch({ type: 'TOGGLE_SOUND' });
          break;
        case 'd':
          if (fm) dispatch({ type: 'FM_DUPLICATE' });
          break;
        case ' ':
          // Also stops Space from clicking whichever button still has focus.
          if (fm && (!fm.finished || isTimerRunning(fm.timer))) timer(isTimerRunning(fm.timer) ? 'pause' : 'start');
          else handled = false;
          break;
        default:
          handled = false;
      }
    }
    if (handled) e.preventDefault();
  });

  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKeyDown(e);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  return (
    <div className="host">
      <TopBar
        state={state}
        code={code}
        relayOnline={relayOnline}
        displays={displays}
        canUndo={game.canUndo}
        onUndo={game.undo}
        onOpenBoard={openBoard}
        onPresent={() => setPresenting(true)}
        onToggleSound={() => dispatch({ type: 'TOGGLE_SOUND' })}
        onNewCode={game.newCode}
        onEndGame={() => dispatch({ type: 'END_GAME' })}
        onHelp={() => setHelp(true)}
      />
      <main className="host-main">
        <div className="host-primary">
          <NextStepCallout step={step} onRun={(b) => run(b.command)} />
          {state.screen === 'round' && state.round ? (
            <RoundPanel state={state} round={state.round} dispatch={dispatch} />
          ) : fm ? (
            <FastMoneyPanel state={state} fm={fm} dispatch={dispatch} onTimer={timer} />
          ) : (
            <GameSummary state={state} code={code} relayOnline={relayOnline} displays={displays} />
          )}
        </div>
        <aside className="host-side">
          <section className="host-preview-card" aria-label="Board preview">
            <div className="host-preview-head">
              <span className="ui-label">Board preview</span>
              <button type="button" className="ui-btn ui-btn--ghost ui-btn--sm" onClick={() => setPresenting(true)}>
                Present <kbd className="ui-kbd">P</kbd>
              </button>
            </div>
            <div className="host-preview">{!presenting && <Board state={state} />}</div>
          </section>
          <TeamCard state={state} team={0} dispatch={dispatch} />
          <TeamCard state={state} team={1} dispatch={dispatch} />
          <ShortcutsLegend fastMoney={!!fm} onHelp={() => setHelp(true)} />
        </aside>
      </main>
      {presenting && (
        <div className="host-present">
          <Board state={state} />
          <button type="button" className="host-present-hint" onClick={() => setPresenting(false)}>
            Exit <kbd className="ui-kbd">P</kbd>
          </button>
        </div>
      )}
      {help && <HelpOverlay onClose={() => setHelp(false)} />}
    </div>
  );
}

/** Browsers only allow audio after a gesture, so resume it on the first click or key. */
function useUnlockAudioOnGesture(): void {
  useEffect(() => {
    const events = ['pointerdown', 'keydown'] as const;
    const unlock = () => {
      if (isAudioUnlocked()) {
        events.forEach((type) => window.removeEventListener(type, unlock, true));
        return;
      }
      void unlockAudio();
    };
    events.forEach((type) => window.addEventListener(type, unlock, true));
    return () => events.forEach((type) => window.removeEventListener(type, unlock, true));
  }, []);
}
