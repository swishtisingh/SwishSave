import { openDB, type IDBPDatabase, type IDBPTransaction } from 'idb';
import { STORE_NAMES, type AppData, type EntityOf, type StoreName } from '@/domain/schema';

const DB_NAME = 'swishsave';
/** Increase when adding stores, and extend `upgrade` below. */
const DB_VERSION = 1;

export type Puts = { [S in StoreName]?: EntityOf<S>[] };
export type Deletes = { [S in StoreName]?: string[] };
export interface ChangeSet {
  put?: Puts;
  remove?: Deletes;
}

/** Storage boundary. A sync backend could replace this without touching features. */
export interface Repository {
  load(): Promise<AppData>;
  /** Applies every change in a single database transaction: all of it or none of it. */
  commit(changes: ChangeSet): Promise<void>;
  replaceAll(data: AppData): Promise<void>;
}

type WriteTransaction = IDBPTransaction<unknown, StoreName[], 'readwrite'>;

/**
 * Runs writes so that they all succeed or none do. IndexedDB commits whatever
 * was already queued if a later `put` throws, so failures must abort explicitly.
 */
async function writeAtomically(
  tx: WriteTransaction,
  write: (tx: WriteTransaction, queue: (request: Promise<unknown>) => void) => void,
): Promise<void> {
  const pending: Promise<unknown>[] = [tx.done];
  try {
    write(tx, (request) => pending.push(request));
    await Promise.all(pending);
  } catch (error) {
    try {
      tx.abort();
    } catch {
      // Already aborted by the failing request.
    }
    await Promise.allSettled(pending);
    throw error;
  }
}

/** Errors browsers raise when the connection has gone, rather than the data being bad. */
const CONNECTION_ERRORS = ['InvalidStateError', 'UnknownError', 'AbortError'];
const isConnectionError = (error: unknown): boolean =>
  CONNECTION_ERRORS.includes((error as { name?: string } | null)?.name ?? '');

export async function openRepository(name = DB_NAME): Promise<Repository> {
  let connection: Promise<IDBPDatabase> | null = null;

  const connect = (): Promise<IDBPDatabase> => {
    if (connection) return connection;
    const forget = () => {
      if (connection === opening) connection = null;
    };
    const opening: Promise<IDBPDatabase> = openDB(name, DB_VERSION, {
      upgrade(database) {
        for (const store of STORE_NAMES) {
          if (!database.objectStoreNames.contains(store)) {
            database.createObjectStore(store, { keyPath: 'id' });
          }
        }
      },
      blocking() {
        // Let a newer version of the app in another tab upgrade the database.
        forget();
        void opening.then((db) => db.close());
      },
      terminated: forget,
    });
    connection = opening;
    opening.catch(forget);
    return opening;
  };

  /**
   * iOS can drop the connection while the app is in the background, sometimes
   * without an event. Reconnects and tries once more. Repeating is safe because
   * every operation is a single transaction that writes whole records by id.
   */
  async function withDatabase<T>(run: (db: IDBPDatabase) => Promise<T>): Promise<T> {
    const current = connect();
    try {
      return await run(await current);
    } catch (error) {
      if (!isConnectionError(error)) throw error;
      if (connection === current) connection = null;
      void current.then(
        (db) => db.close(),
        () => {},
      );
      return run(await connect());
    }
  }

  // Fail at startup, not on the first save, when storage is blocked.
  await connect();

  return {
    load: () =>
      withDatabase(async (db) => {
        const tx = db.transaction(STORE_NAMES, 'readonly');
        const rows = await Promise.all(STORE_NAMES.map((store) => tx.objectStore(store).getAll()));
        await tx.done;
        return Object.fromEntries(STORE_NAMES.map((store, i) => [store, rows[i]])) as AppData;
      }),

    async commit({ put = {}, remove = {} }) {
      const stores = STORE_NAMES.filter((s) => put[s]?.length || remove[s]?.length);
      if (!stores.length) return;
      await withDatabase((db) =>
        writeAtomically(db.transaction(stores, 'readwrite'), (tx, queue) => {
          for (const store of stores) {
            for (const id of remove[store] ?? []) queue(tx.objectStore(store).delete(id));
            for (const row of put[store] ?? []) queue(tx.objectStore(store).put(row));
          }
        }),
      );
    },

    replaceAll: (data) =>
      withDatabase((db) =>
        writeAtomically(db.transaction(STORE_NAMES, 'readwrite'), (tx, queue) => {
          for (const store of STORE_NAMES) {
            queue(tx.objectStore(store).clear());
            for (const row of data[store]) queue(tx.objectStore(store).put(row));
          }
        }),
      ),
  };
}
