import { useHashRoute } from './hooks/useHashRoute';
import { HostGameProvider } from './sync/GameContext';
import { BoardScreen } from './screens/BoardScreen';
import { EditorScreen } from './screens/EditorScreen';
import { HostScreen } from './screens/HostScreen';
import { SetupScreen } from './screens/SetupScreen';

export function App() {
  const { route } = useHashRoute();

  // The board window is a read-only mirror and must never own game state.
  if (route === 'board') return <BoardScreen />;

  return (
    <HostGameProvider>
      {route === 'host' ? <HostScreen /> : route === 'editor' ? <EditorScreen /> : <SetupScreen />}
    </HostGameProvider>
  );
}
