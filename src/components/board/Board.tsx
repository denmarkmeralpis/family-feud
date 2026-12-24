// OWNER: board agent (PLAN.md §9, package C).
import type { GameState } from '../../game/types';
import { FastMoneyView } from './FastMoneyView';
import { GameOverView } from './GameOverView';
import { RoundView } from './RoundView';
import { Stage } from './Stage';
import { StrikeOverlay } from './StrikeOverlay';
import { TitleView } from './TitleView';
import './board.css';
import './board-round.css';
import './board-screens.css';
import './board-fm.css';
import './board-fx.css';

export interface BoardProps {
  /** null → idle "waiting for host" title card. */
  state: GameState | null;
}

/**
 * The audience display. Fills its parent (100% × 100%) and letterboxes a
 * 1920×1080 stage scaled to fit. Purely visual: no audio, no dispatch.
 */
export function Board({ state }: BoardProps) {
  return (
    <Stage>
      <div key={sceneKey(state)} className="board-scene">
        <Scene state={state} />
      </div>
      <StrikeOverlay fx={state?.fx} />
    </Stage>
  );
}

// A new round remounts the scene, so last round's tiles never flip back on screen.
function sceneKey(state: GameState | null): string {
  if (!state) return 'idle';
  if (state.screen === 'round' && state.round) return `round-${state.round.number}`;
  return state.screen;
}

function Scene({ state }: BoardProps) {
  if (!state) return <TitleView state={null} />;
  switch (state.screen) {
    case 'title':
      return <TitleView state={state} />;
    case 'round':
      return state.round ? <RoundView state={state} round={state.round} /> : <TitleView state={state} />;
    case 'gameOver':
      return <GameOverView state={state} />;
    case 'fastMoney':
      return state.fastMoney ? <FastMoneyView state={state} fm={state.fastMoney} /> : <GameOverView state={state} />;
  }
}
