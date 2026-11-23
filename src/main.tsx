import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/theme.css';
import { App } from './App';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Could not find #root mount node.');
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
