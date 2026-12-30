import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Register offline-first PWA service worker
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Non-blocking: app still runs normally with localStorage persistence
    });
  });
}

createRoot(document.getElementById('root')!).render(<App />);
