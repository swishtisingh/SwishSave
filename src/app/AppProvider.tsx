import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { createActions } from '@/data/actions';
import type { DataStore } from '@/data/store';
import { todayISO } from '@/domain/dates';
import { EntrySheet } from '@/features/transactions/EntrySheet';
import { ConfirmDialog, type ConfirmOptions } from '@/ui/Sheet';
import { AppContext, type AppContextValue, type EntryRequest, type NoticeAction } from './context';

/** Re-checks the date whenever the app returns to the foreground, and once a minute. */
function useToday() {
  const [today, setToday] = useState(() => todayISO());
  useEffect(() => {
    const refresh = () => setToday(todayISO());
    const timer = setInterval(refresh, 60_000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  return today;
}

function useTheme(theme: 'system' | 'light' | 'dark') {
  useEffect(() => {
    const query = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && query.matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
      for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
        meta.content = dark ? '#101511' : '#f6f3ea';
      }
    };
    apply();
    query.addEventListener('change', apply);
    return () => query.removeEventListener('change', apply);
  }, [theme]);
}

export function AppProvider({ store, children }: { store: DataStore; children: ReactNode }) {
  const data = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const actions = useMemo(() => createActions(store), [store]);
  const today = useToday();
  const settings = data.settings[0]!;
  useTheme(settings.theme);

  const [entry, setEntry] = useState<EntryRequest | null>(null);
  const [question, setQuestion] = useState<
    (ConfirmOptions & { resolve: (value: boolean) => void }) | null
  >(null);
  const [notice, setNotice] = useState<{ text: string; action?: NoticeAction } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const openEntry = useCallback((request: EntryRequest = { mode: 'new' }) => setEntry(request), []);
  const confirm = useCallback(
    (options: ConfirmOptions) =>
      new Promise<boolean>((resolve) => setQuestion({ ...options, resolve })),
    [],
  );
  const notify = useCallback((text: string, action?: NoticeAction) => {
    clearTimeout(timer.current);
    setNotice({ text, action });
    timer.current = setTimeout(() => setNotice(null), action ? 7000 : 3000);
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({ data, settings, today, actions, openEntry, confirm, notify }),
    [data, settings, today, actions, openEntry, confirm, notify],
  );

  return (
    <AppContext value={value}>
      {children}
      {entry && <EntrySheet request={entry} onClose={() => setEntry(null)} />}
      {question && (
        <ConfirmDialog
          title={question.title}
          message={question.message}
          confirmLabel={question.confirmLabel}
          onResult={(confirmed) => {
            question.resolve(confirmed);
            setQuestion(null);
          }}
        />
      )}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 top-[calc(0.75rem+env(safe-area-inset-top))] z-50 flex justify-center px-4"
      >
        {notice && (
          <div className="page flex items-center rounded-full bg-ink px-5 text-sm font-medium text-bg shadow-lg">
            <p className="py-2.5">{notice.text}</p>
            {notice.action && (
              <button
                type="button"
                onClick={() => {
                  clearTimeout(timer.current);
                  setNotice(null);
                  notice.action?.run();
                }}
                className="pointer-events-auto -mr-3 ml-2 min-h-11 px-3 font-bold underline underline-offset-4"
              >
                {notice.action.label}
              </button>
            )}
          </div>
        )}
      </div>
    </AppContext>
  );
}
