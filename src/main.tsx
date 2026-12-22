import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, HashRouter } from 'react-router-dom';
import App from './App';
import { SiteProvider } from './context/SiteContext';
import { IS_STATIC_DEMO } from './lib/api';
import './styles/index.css';

const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || '/';

function AppShell() {
  return (
    <SiteProvider>
      <App />
    </SiteProvider>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {IS_STATIC_DEMO ? (
      <HashRouter>
        <AppShell />
      </HashRouter>
    ) : (
      <BrowserRouter basename={basename}>
        <AppShell />
      </BrowserRouter>
    )}
  </StrictMode>,
);
