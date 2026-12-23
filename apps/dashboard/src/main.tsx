import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { releaseBootSplash } from './app/boot-splash.js';
import { watchInstall } from './app/install.js';
import { listenForNewVersion } from './app/new-version.js';
import { watchScrollbars } from '@smartapp/ui/lib/quiet-scrollbars';

listenForNewVersion();
// Chrome's install offer can come before React draws (T153).
watchInstall();
releaseBootSplash();
watchScrollbars();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
