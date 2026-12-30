import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/app/App';
import { AppProvider } from '@/app/AppProvider';
import { ErrorBoundary } from '@/app/ErrorBoundary';
import { openRepository } from '@/data/db';
import { requestPersistence } from '@/data/persist';
import { createStore } from '@/data/store';
import './index.css';

const root = createRoot(document.getElementById('root')!);

async function start() {
  const store = await createStore(await openRepository());
  if (store.getSnapshot().settings[0]?.onboarded) requestPersistence();
  root.render(
    <StrictMode>
      <ErrorBoundary>
        <AppProvider store={store}>
          <App />
        </AppProvider>
      </ErrorBoundary>
    </StrictMode>,
  );
}

start().catch((error: unknown) => {
  console.error(error);
  root.render(
    <main className="mx-auto max-w-sm p-8 pt-24 text-center">
      <h1 className="text-xl font-bold">SwishSave can't open its storage</h1>
      <p className="mt-3 text-muted">
        Your browser is blocking on-device storage. Private Browsing often causes this. Open the app
        in a normal window and try again.
      </p>
    </main>,
  );
});
