// OWNER: board agent (PLAN.md §9).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { unlockAudio, useFxPlayer } from '../audio/sfx';
import { Board } from '../components/board/Board';
import { DEMO_KINDS, demoState, type DemoKind } from '../game/demo';
import { isTimerRunning, timerRemaining } from '../game/selectors';
import type { Cue, GameState, PlayerIndex } from '../game/types';
import { useHashRoute } from '../hooks/useHashRoute';
import { useBoardGame } from '../sync/useBoardGame';
import './board-screen.css';

const IDLE_MS = 2000;

function isDemoKind(value: string | null): value is DemoKind {
  return value !== null && (DEMO_KINDS as readonly string[]).includes(value);
}

export function BoardScreen() {
  const { params } = useHashRoute();
  const demo = params.get('demo');
  // Separate components so demo mode never opens the sync channel.
  if (isDemoKind(demo)) return <DemoBoard key={demo} kind={demo} />;
  return <LiveBoard />;
}

function LiveBoard() {
  const { state } = useBoardGame();
  return <BoardShell state={state} gate />;
}

// ---------------------------------------------------------------------------
// Shell: sound, start gate, fullscreen, idle cursor
// ---------------------------------------------------------------------------

function enterFullscreen(): void {
  const el = document.documentElement;
  if (document.fullscreenElement || typeof el.requestFullscreen !== 'function') return;
  try {
    el.requestFullscreen().catch(() => {});
  } catch {
    // Fullscreen is a nicety; some embeds and browsers refuse it.
  }
}

function toggleFullscreen(): void {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else enterFullscreen();
}

function usePointerActive(ms: number): boolean {
  const [active, setActive] = useState(false);
  useEffect(() => {
    let timer = 0;
    const wake = () => {
      setActive(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setActive(false), ms);
    };
    window.addEventListener('pointermove', wake);
    window.addEventListener('pointerdown', wake);
    return () => {
      window.removeEventListener('pointermove', wake);
      window.removeEventListener('pointerdown', wake);
      window.clearTimeout(timer);
    };
  }, [ms]);
  return active;
}

interface BoardShellProps {
  state: GameState | null;
  /** Show the "Click to start" overlay that unlocks audio and enters fullscreen. */
  gate?: boolean;
  hint?: ReactNode;
}

function BoardShell({ state, gate = false, hint }: BoardShellProps) {
  useFxPlayer(state?.fx, !!state?.soundOn);
  const [started, setStarted] = useState(!gate);
  const startedAt = useRef(0);
  const active = usePointerActive(IDLE_MS);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Without the gate (demo mode), unlock audio on the first gesture instead.
  useEffect(() => {
    if (gate) return;
    const unlock = () => {
      unlockAudio().catch(() => {});
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [gate]);

  const start = () => {
    unlockAudio().catch(() => {});
    enterFullscreen();
    startedAt.current = Date.now();
    setStarted(true);
  };

  const onDoubleClick = () => {
    // The start click's own double-click must not immediately leave fullscreen.
    if (!started || Date.now() - startedAt.current < 700) return;
    toggleFullscreen();
  };

  return (
    <div className={`board-screen ${active ? '' : 'board-screen--idle'}`} onDoubleClick={onDoubleClick}>
      <Board state={state} />
      {!started && (
        <button type="button" className="board-screen__start" onClick={start} autoFocus>
          <span className="board-screen__start-card">
            <span className="board-screen__start-title">Click to start</span>
            <span className="board-screen__start-sub">Turns on sound and full screen</span>
          </span>
        </button>
      )}
      {hint && <div className={`board-screen__hint ${active ? 'board-screen__hint--on' : ''}`}>{hint}</div>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Demo playground: local-only state changes for QA'ing animations
// ---------------------------------------------------------------------------

function bump(s: GameState, cues: Cue[], strikes?: number): GameState['fx'] {
  return strikes ? { id: s.fx.id + 1, cues, strikes } : { id: s.fx.id + 1, cues };
}

function demoReveal(s: GameState, index: number): GameState {
  const r = s.round;
  if (s.screen !== 'round' || !r || index >= r.revealed.length) return s;
  const on = !r.revealed[index];
  const revealed = r.revealed.map((v, i) => (i === index ? on : v));
  return {
    ...s,
    round: { ...r, revealed, questionVisible: on || r.questionVisible },
    fx: on ? bump(s, ['ding']) : s.fx,
  };
}

function demoFmCycle(s: GameState, player: PlayerIndex, q: number): GameState {
  const fm = s.fastMoney;
  if (s.screen !== 'fastMoney' || !fm || q >= fm.questions.length) return s;
  const e = fm.entries[player][q];
  let next = e;
  let cues: Cue[] = [];
  if (!e.textShown) {
    const fallback = fm.questions[q].answers[player] ?? fm.questions[q].answers[0];
    next = e.text ? { ...e, textShown: true } : { ...e, text: fallback.text, points: fallback.points, textShown: true };
    cues = ['flip'];
  } else if (!e.pointsShown) {
    next = { ...e, pointsShown: true };
    cues = [e.points > 0 ? 'ding' : 'buzzer'];
  } else {
    next = { ...e, textShown: false, pointsShown: false };
  }
  const row = fm.entries[player].map((x, i) => (i === q ? next : x));
  const entries: typeof fm.entries = player === 0 ? [row, fm.entries[1]] : [fm.entries[0], row];
  return { ...s, fastMoney: { ...fm, entries }, fx: cues.length ? bump(s, cues) : s.fx };
}

function demoDigit(s: GameState, digit: number): GameState {
  if (s.screen === 'round') return digit >= 1 && digit <= 8 ? demoReveal(s, digit - 1) : s;
  if (s.screen === 'fastMoney') {
    const slot = digit === 0 ? 10 : digit;
    return slot <= 5 ? demoFmCycle(s, 0, slot - 1) : demoFmCycle(s, 1, slot - 6);
  }
  return s;
}

function demoStrike(s: GameState, count: number): GameState {
  const r = s.round;
  const round = r && s.screen === 'round' && r.phase === 'play' ? { ...r, strikes: count } : r;
  return { ...s, round, fx: bump(s, ['strike'], count) };
}

function demoToggleTimer(s: GameState, now: number): GameState {
  const fm = s.fastMoney;
  if (!fm) return s;
  const t = fm.timer;
  const timer = isTimerRunning(t)
    ? { ...t, remainingMs: timerRemaining(t, now), startedAt: null }
    : { ...t, remainingMs: t.remainingMs > 0 ? t.remainingMs : t.durationMs, startedAt: now };
  return { ...s, fastMoney: { ...fm, timer } };
}

function demoHint(s: GameState): string {
  if (s.screen === 'round') return '1–8 reveal · X strike · Q question · R reset · F full screen';
  if (s.screen === 'fastMoney') return '1–5 / 6–0 reveal rows · H hide P1 · T timer · R reset · F full screen';
  return 'X strike · R reset · F full screen';
}

function DemoBoard({ kind }: { kind: DemoKind }) {
  const [state, setState] = useState<GameState>(() => demoState(kind));
  const strikeCount = useRef(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (/^[0-9]$/.test(key)) {
        setState((s) => demoDigit(s, Number(key)));
      } else if (key === 'x') {
        strikeCount.current = (strikeCount.current % 3) + 1;
        const n = strikeCount.current;
        setState((s) => demoStrike(s, n));
      } else if (key === 'r') {
        strikeCount.current = 0;
        setState((s) => ({ ...demoState(kind), fx: { id: s.fx.id + 1, cues: [] } }));
      } else if (key === 'q') {
        setState((s) => (s.round ? { ...s, round: { ...s.round, questionVisible: !s.round.questionVisible } } : s));
      } else if (key === 'h') {
        setState((s) => (s.fastMoney ? { ...s, fastMoney: { ...s.fastMoney, hideFirst: !s.fastMoney.hideFirst } } : s));
      } else if (key === 't') {
        const now = Date.now();
        setState((s) => demoToggleTimer(s, now));
      } else {
        return;
      }
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [kind]);

  return (
    <BoardShell
      state={state}
      hint={
        <>
          <strong>DEMO · {kind}</strong> {demoHint(state)}
        </>
      }
    />
  );
}
