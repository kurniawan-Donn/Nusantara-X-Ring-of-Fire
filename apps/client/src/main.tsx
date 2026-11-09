import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './i18n';
import './styles.css';
import { App } from './App';
import { AuthProvider } from './auth/AuthContext';
import { DevMapPage } from './dev/DevMapPage';

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('#root element missing');

// Development-only tools live on their own paths (Vite serves index.html for every path in dev).
const isDevMap = import.meta.env.DEV && window.location.pathname === '/dev/map';

createRoot(rootElement).render(
  <StrictMode>
    {isDevMap ? (
      <DevMapPage />
    ) : (
      <AuthProvider>
        <App />
      </AuthProvider>
    )}
  </StrictMode>,
);
