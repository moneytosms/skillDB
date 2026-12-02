import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {cleanupLegacy, migrateV1} from './lib/migrateV1';
import {useStore} from './store/useStore';
import {initStorageGuard} from './lib/storageGuard';
import {registerSW} from 'virtual:pwa-register';

if (import.meta.env.PROD) registerSW({immediate: true});

const root = createRoot(document.getElementById('root')!);
root.render(
  <div className="flex h-screen bg-background" aria-busy="true" aria-label="Loading skillDB">
    <div className="hidden md:block w-20 border-r border-border bg-card" />
    <div className="flex-1 p-8 space-y-4 max-w-4xl">
      <div className="h-8 w-48 rounded-md bg-muted animate-pulse" />
      <div className="h-4 w-80 rounded-md bg-muted animate-pulse" />
      <div className="h-40 rounded-xl bg-muted animate-pulse" />
    </div>
  </div>,
);

const boot = async () => {
  try {
    await migrateV1();
    await cleanupLegacy();
    await useStore.getState().hydrate();
    void initStorageGuard();
  } catch (err) {
    console.error('Failed to load data from IndexedDB', err);
  }
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
};

void boot();
