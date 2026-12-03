import './compat';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import './ui/styles.css';
import './ui/library.css';
import './ui/overview.css';
import './ui/notebook.css';
import './ui/nav.css';
import './ui/library2.css';
import './ui/b10.css';
import './ui/b11.css';
import './ui/b12.css';
import './ui/b12b.css';
import './ui/dark.css';
import { startPrefs } from './ui/appPrefs';
import { registerServiceWorker } from './sw-register';
import { installCrashHandler } from './ui/crash';

installCrashHandler();
startPrefs();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

registerServiceWorker();
