import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { releaseBootSplash } from './app/boot-splash.js';
import { watchInstall } from './app/install.js';
import { listenForNewVersion } from './app/new-version.js';

listenForNewVersion();
// Chrome's install offer can come before React draws (T152).
watchInstall();
releaseBootSplash();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
