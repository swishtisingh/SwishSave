import { CARD_CHARGES, type SpendingCategoryId } from './categories';
import type { ISODate, MonthKey } from './dates';
import { monthOf } from './dates';
import { sumBy, type Paise } from './money';
import type { Account, AppData, CardAccount, Transaction } from './schema';

export interface Posting {
  accountId: string;
  delta: Paise;
}

/**
 * The one place that decides how a transaction moves balances. Everything else
 * is derived from these postings, which is what prevents double-counting:
 * transfers and card payments always post two legs that sum to zero.
 *
 * Card balances are liabilities, so money owed is a negative balance.
 */
export function postings(tx: Transaction): Posting[] {
  switch (tx.kind) {
    case 'expense':
      return [{ accountId: tx.accountId, delta: -tx.amount }];
    case 'refund':
    case 'income':
    case 'money_back':
      return [{ accountId: tx.accountId, delta: tx.amount }];
    case 'transfer':
      return [
        { accountId: tx.fromAccountId, delta: -tx.amount },
        { accountId: tx.toAccountId, delta: tx.amount },
      ];
    case 'card_payment':
      return [
        { accountId: tx.fromAccountId, delta: -tx.amount },
        { accountId: tx.cardId, delta: tx.amount },
      ];
    case 'card_charge':
      return [{ accountId: tx.cardId, delta: -tx.amount }];
    case 'adjustment':
      return [
        { accountId: tx.accountId, delta: tx.direction === 'increase' ? tx.amount : -tx.amount },
      ];
    case 'earmark':
      return [];
  }
}

/**
 * Effect on consumption spending. Only purchases, refunds and card charges
 * count. Transfers, savings, deposits and card repayments are always zero.
 */
export function spendingOf(
  tx: Transaction,
): { categoryId: SpendingCategoryId; amount: Paise } | null {
  switch (tx.kind) {
    case 'expense':
      return { categoryId: tx.categoryId, amount: tx.amount };
    case 'refund':
      return { categoryId: tx.categoryId, amount: -tx.amount };
    case 'card_charge':
      return { categoryId: CARD_CHARGES, amount: tx.amount };
    default:
      return null;
  }
}

export type Balances = ReadonlyMap<string, Paise>;

/** Account balances including everything dated on or before `asOf`. */
export function balancesAsOf(transactions: Iterable<Transaction>, asOf: ISODate): Balances {
  const balances = new Map<string, Paise>();
  for (const tx of transactions) {
    if (tx.date > asOf) continue;
    for (const { accountId, delta } of postings(tx)) {
      balances.set(accountId, (balances.get(accountId) ?? 0) + delta);
    }
  }
  return balances;
}

export const isCard = (account: Account): account is CardAccount => account.kind === 'card';
/** Money that can be spent today. Savings, investments and deposits are excluded. */
export const isSpendable = (account: Account): boolean =>
  account.kind === 'bank' || account.kind === 'cash';

export const availableCash = (accounts: Account[], balances: Balances): Paise =>
  sumBy(accounts.filter(isSpendable), (account) => balances.get(account.id) ?? 0);

export const touchesAccount = (tx: Transaction, accountId: string): boolean =>
  postings(tx).some((posting) => posting.accountId === accountId);

/** Display order. The id breaks ties, so entries saved together never swap places. */
export const newestFirst = (a: Transaction, b: Transaction): number =>
  b.date.localeCompare(a.date) ||
  b.createdAt.localeCompare(a.createdAt) ||
  b.id.localeCompare(a.id);

/** Whether anything beyond balance adjustments depends on an account. */
export const hasHistory = (data: AppData, accountId: string): boolean =>
  data.transactions.some((tx) => tx.kind !== 'adjustment' && touchesAccount(tx, accountId)) ||
  data.incomeSources.some((s) => s.accountId === accountId || s.heldAccountId === accountId) ||
  data.statements.some((s) => s.cardId === accountId);

/** Net spending per category for one month, up to and including `asOf`. */
export function spendingByCategory(
  transactions: Iterable<Transaction>,
  month: MonthKey,
  asOf: ISODate,
): Map<SpendingCategoryId, Paise> {
  const totals = new Map<SpendingCategoryId, Paise>();
  for (const tx of transactions) {
    if (monthOf(tx.date) !== month || tx.date > asOf) continue;
    const spending = spendingOf(tx);
    if (spending) {
      totals.set(spending.categoryId, (totals.get(spending.categoryId) ?? 0) + spending.amount);
    }
  }
  return totals;
}
