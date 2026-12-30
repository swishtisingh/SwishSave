import { createContext, use } from 'react';
import type { Actions } from '@/data/actions';
import type { ISODate } from '@/domain/dates';
import type { AppData, Settings, Transaction, TransactionKind } from '@/domain/schema';
import type { ConfirmOptions } from '@/ui/Sheet';

/** What the entry sheet opens with: an existing transaction, or a pre-filled new one. */
export type EntryRequest =
  | { mode: 'edit'; transaction: Transaction }
  | { mode: 'new'; kind?: TransactionKind; accountId?: string };

export interface NoticeAction {
  label: string;
  run: () => void;
}

export interface AppContextValue {
  data: AppData;
  settings: Settings;
  today: ISODate;
  actions: Actions;
  openEntry: (request?: EntryRequest) => void;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  /** Shows a short message, optionally with one button such as Undo. */
  notify: (message: string, action?: NoticeAction) => void;
}

export const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const value = use(AppContext);
  if (!value) throw new Error('useApp must be used inside AppProvider');
  return value;
}
