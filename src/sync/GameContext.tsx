// OWNER: infra agent (PLAN.md §9, package F).
import { createContext, useContext, type ReactNode } from 'react';
import { useHostGame, type HostGame } from './useHostGame';

const GameContext = createContext<HostGame | null>(null);

/** Wraps every non-board route so setup, host and editor share one HostGame. */
export function HostGameProvider({ children }: { children: ReactNode }) {
  const game = useHostGame();
  return <GameContext.Provider value={game}>{children}</GameContext.Provider>;
}

export function useGame(): HostGame {
  const game = useContext(GameContext);
  if (!game) throw new Error('useGame must be used inside <HostGameProvider>');
  return game;
}
