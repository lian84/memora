import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { AuthGate } from './components/AuthGate';
import { I18nProvider } from './i18n';
import './index.css';

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <I18nProvider><AuthGate><App /></AuthGate></I18nProvider>
  </React.StrictMode>,
);

// In produzione registra il service worker PWA. In development non va attivato
// per evitare cache di bundle e HMR non aggiornati.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(error => {
      console.warn('[memora] Service worker non registrato:', error);
    });
  });
}
