import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import './lib/theme';
import App from './App';
import ErrorBoundary from './components/ErrorBoundary';
import { Toasts } from './components/toast';

// After an update, an open tab may ask for a page file that is gone: load the new site once
window.addEventListener('vite:preloadError', e => {
  if (sessionStorage.getItem('utara-reloaded') === __BUILD__) return;
  sessionStorage.setItem('utara-reloaded', __BUILD__);
  e.preventDefault();
  window.location.reload();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
      <Toasts />
    </ErrorBoundary>
  </StrictMode>,
);
