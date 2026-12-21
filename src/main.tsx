import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './app/providers/AuthProvider';
import { AppRoutes } from './app/routes/AppRoutes';
import { installNumberInputWheelGuard } from './shared/utils/numberInputWheel';
import { applyRememberedBrandColor } from './shared/branding/theme';
import { applyRememberedUiScale } from './shared/branding/uiScale';
import './index.css';

// Apply the last known system color before the first paint; the server value refreshes it.
applyRememberedBrandColor();
applyRememberedUiScale();

const removeNumberInputWheelGuard = installNumberInputWheelGuard();
if (import.meta.hot) import.meta.hot.dispose(removeNumberInputWheelGuard);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch((error) => {
      console.error('No se pudo registrar el service worker', error);
    });
  });
}

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 5 * 60 * 1000, retry: 1 } },
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <AppRoutes />
          <Toaster position="top-center" containerStyle={{ top: 'calc(4.75rem + env(safe-area-inset-top))' }} />
        </AuthProvider>
      </QueryClientProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
