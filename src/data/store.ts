import { STORE_NAMES, type AppData, type Settings, type StoreName } from '@/domain/schema';
import { nowISO } from '@/lib/id';
import type { ChangeSet, Repository } from './db';

export const defaultSettings = (): Settings => ({
  id: 'app',
  onboarded: false,
  protectedBuffer: 0,
  theme: 'system',
  lastBackupAt: null,
  createdAt: nowISO(),
});

export const emptyData = (): AppData => ({
  accounts: [],
  transactions: [],
  budgets: [],
  obligations: [],
  occurrences: [],
  incomeSources: [],
  allocationPlans: [],
  goals: [],
  statements: [],
  settings: [defaultSettings()],
});

/** Returns new data with a change set applied. Untouched stores keep their identity. */
export function applyChanges(data: AppData, { put = {}, remove = {} }: ChangeSet): AppData {
  const next: Record<string, unknown> = { ...data };
  for (const store of STORE_NAMES) {
    const puts: { id: string }[] = put[store] ?? [];
    const removes = remove[store] ?? [];
    if (!puts.length && !removes.length) continue;
    const rows = new Map<string, unknown>(
      (data[store as StoreName] as { id: string }[]).map((row) => [row.id, row]),
    );
    for (const id of removes) rows.delete(id);
    for (const row of puts) rows.set(row.id, row);
    next[store] = [...rows.values()];
  }
  return next as AppData;
}

export interface DataStore {
  getSnapshot(): AppData;
  subscribe(listener: () => void): () => void;
  commit(changes: ChangeSet): Promise<void>;
  replaceAll(data: AppData): Promise<void>;
}

/**
 * In-memory view of the database. IndexedDB is written first and memory only
 * after it succeeds, so the screen never shows something that was not saved.
 */
export async function createStore(
  repository: Repository,
  channelName: string | null = 'swishsave',
): Promise<DataStore> {
  const load = async (): Promise<AppData> => {
    const loaded = await repository.load();
    return loaded.settings.length ? loaded : { ...loaded, settings: [defaultSettings()] };
  };
  let data = await load();
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((listener) => listener());

  // Keeps several open tabs in step on the same device.
  const channel =
    channelName && typeof BroadcastChannel !== 'undefined'
      ? new BroadcastChannel(channelName)
      : null;
  if (channel) {
    channel.onmessage = () => {
      void load().then((fresh) => {
        data = fresh;
        notify();
      });
    };
  }

  return {
    getSnapshot: () => data,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async commit(changes) {
      await repository.commit(changes);
      data = applyChanges(data, changes);
      notify();
      channel?.postMessage('changed');
    },
    async replaceAll(next) {
      await repository.replaceAll(next);
      data = next;
      notify();
      channel?.postMessage('changed');
    },
  };
}
