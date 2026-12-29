import './lib/otherhands';
import { Fragment, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import './lib/theme';
import App from './App';
import ErrorBoundary from './components/ErrorBoundary';
import { Toasts } from './components/toast';
import { useLang } from './i18n';

// After an update, an open tab may ask for a page file that is gone: load the new site once
window.addEventListener('vite:preloadError', e => {
  if (sessionStorage.getItem('utara-reloaded') === __BUILD__) return;
  sessionStorage.setItem('utara-reloaded', __BUILD__);
  e.preventDefault();
  window.location.reload();
});

/** A new language builds every page again. */
function Site() {
  const lang = useLang(s => s.lang);
  return <Fragment key={lang}><App /><Toasts /></Fragment>;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <Site />
    </ErrorBoundary>
  </StrictMode>,
);
