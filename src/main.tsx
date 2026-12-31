import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

if (typeof window !== 'undefined') {
  if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
    if (import.meta.env.PROD) {
      import('virtual:pwa-register')
        .then(({ registerSW }) => {
          registerSW({
            immediate: true,
            onRegisteredSW(_swUrl, registration) {
              if (!registration) return;
              let lastCheck = Date.now();
              const checkUpdate = () => {
                if (document.visibilityState === 'hidden') return;
                const now = Date.now();
                if (now - lastCheck < 5 * 60_000) return;
                lastCheck = now;
                void registration.update().catch(() => {});
              };
              document.addEventListener('visibilitychange', checkUpdate);
              window.addEventListener('online', checkUpdate);
            },
            onRegisterError() {
              // Never block app boot if SW registration fails (e.g. private browsing / iframe)
            },
          });
        })
        .catch(() => {});
    } else {
      // Remove any previously registered dev-mode SW so preview always loads fresh modules
      navigator.serviceWorker
        .getRegistrations()
        .then((registrations) => {
          for (const reg of registrations) {
            void reg.unregister();
          }
        })
        .catch(() => {});
    }
  }

  // Block two-finger pinch zoom and iOS Safari gesture zoom
  const preventGesture = (e: Event) => {
    e.preventDefault();
  };
  document.addEventListener('gesturestart', preventGesture, { passive: false });
  document.addEventListener('gesturechange', preventGesture, { passive: false });
  document.addEventListener('gestureend', preventGesture, { passive: false });

  document.addEventListener(
    'touchmove',
    (e: TouchEvent) => {
      if (e.touches.length > 1) {
        e.preventDefault();
      }
    },
    { passive: false }
  );

  document.addEventListener(
    'touchstart',
    (e: TouchEvent) => {
      if (e.touches.length > 1) {
        e.preventDefault();
      }
    },
    { passive: false }
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
