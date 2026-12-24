import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Shared styles load first so package CSS can override the ui-* primitives.
import './styles/tokens.css';
import './styles/global.css';
import './styles/ui.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
