/**
 * src/main.tsx
 *
 * Application entry point — mounts the React root.
 */
import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { LoginGate } from './components/LoginGate';
import './index.css';

const root = document.getElementById('root');
if (!root) throw new Error('Root element #root not found in index.html');

ReactDOM.createRoot(root).render(
  <React.StrictMode>
    <LoginGate>
      <App />
    </LoginGate>
  </React.StrictMode>
);
