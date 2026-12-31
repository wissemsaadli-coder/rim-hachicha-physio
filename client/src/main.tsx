import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { ServerWakeGate } from './components/ServerWakeGate';
import { i18nReady } from './i18n';
import { applyCachedBrand } from './features/clinic/brand';
import './index.css';

applyCachedBrand();

// Render once the visitor's language is loaded, so no untranslated text flashes.
void i18nReady.finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      {import.meta.env.VITE_WAKE_SERVER === 'true' ? (
        <ServerWakeGate>
          <App />
        </ServerWakeGate>
      ) : (
        <App />
      )}
    </StrictMode>,
  );
});
