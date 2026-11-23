import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from './App.js';
import '@fontsource-variable/manrope';
import './styles/app.css';
import { applyAppearance, readAppearance } from './state/appearance.js';
import { applyLanguage } from './i18n/index.js';

applyAppearance(readAppearance());
applyLanguage();
window.addEventListener('languagechange', () => applyLanguage());

const queryClient = new QueryClient();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);
