import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {cleanupLegacy, migrateV1} from './lib/migrateV1';
import {useStore} from './store/useStore';

const root = createRoot(document.getElementById('root')!);
root.render(<div className="p-8 text-sm text-muted-foreground">Loading…</div>);

const boot = async () => {
  try {
    await migrateV1();
    await cleanupLegacy();
    await useStore.getState().hydrate();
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
