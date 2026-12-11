import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import { initializeBackend } from './store/backend';

const root = ReactDOM.createRoot(document.getElementById('root')!);

const BackendApp: React.FC = () => {
  const [ready, setReady] = React.useState(false);
  const [error, setError] = React.useState('');

  React.useEffect(() => {
    let active = true;
    initializeBackend()
      .catch(backendError => {
        console.error('Unable to initialize Supabase:', backendError);
        if (active) setError(backendError instanceof Error ? backendError.message : 'The backend could not be reached.');
      })
      .finally(() => {
        if (active) setReady(true);
      });

    const handleBackendError = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      setError(detail || 'A backend operation failed. Your changes may not have been saved.');
    };
    window.addEventListener('sdm:backend-error', handleBackendError);
    return () => {
      active = false;
      window.removeEventListener('sdm:backend-error', handleBackendError);
    };
  }, []);

  if (!ready) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-obsidian px-6 text-center">
        <div role="status" aria-live="polite" aria-label="Connecting to SDM" className="flex flex-col items-center">
          <div className="relative grid h-16 w-16 place-items-center">
            <div aria-hidden="true" className="absolute inset-0 animate-spin rounded-full border-[3px] border-gold/20 border-t-gold motion-reduce:animate-none" />
            <span className="font-heading text-lg font-bold text-gold">SDM</span>
          </div>
          <p className="mt-5 font-heading text-lg font-semibold text-white">Connecting to SDM</p>
          <p className="mt-1 text-sm text-gray-400">Getting everything ready for you…</p>
        </div>
      </main>
    );
  }

  return (
    <>
      {error && (
        <div role="alert" className="sdm-backend-error fixed bottom-20 left-4 right-4 z-[100] lg:bottom-4 mx-auto flex max-w-3xl items-center justify-between gap-4 rounded-xl border border-red-500/30 bg-red-950/95 px-4 py-3 text-sm text-[#fee2e2] shadow-xl">
          <span>{error}. Check Supabase connectivity and refresh before continuing.</span>
          <button onClick={() => window.location.reload()} className="shrink-0 rounded-lg border border-red-300/30 px-3 py-1.5 font-semibold hover:bg-red-500/20">Refresh</button>
        </div>
      )}
      <App />
    </>
  );
};

root.render(
  <React.StrictMode>
    <BackendApp />
  </React.StrictMode>
);
