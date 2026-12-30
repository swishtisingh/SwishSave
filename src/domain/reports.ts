import type { SpendingCategoryId } from './categories';
import { addMonthsToKey, endOfMonth, monthOf, type ISODate, type MonthKey } from './dates';
import { availableCash, balancesAsOf, isSpendable, postings, spendingByCategory } from './ledger';
import { sum, type Paise } from './money';
import type { AppData } from './schema';

export interface MonthReport {
  month: MonthKey;
  /** Salary, recurring income, bonuses and interest. */
  income: Paise;
  /** Friends repaying you and similar. Reported apart from income. */
  moneyBack: Paise;
  expenses: Paise;
  byCategory: { categoryId: SpendingCategoryId; amount: Paise }[];
  cardRepayments: Paise;
  /** Net transfers into savings accounts. */
  savings: Paise;
  /** Net transfers into investment accounts. */
  investments: Paise;
  /** Net change in cash set aside for goals inside spendable accounts. */
  earmarked: Paise;
  /** Change in spendable cash, leaving out opening balances and reconciliations. */
  netCashFlow: Paise;
  adjustments: Paise;
  closingBalance: Paise;
}

export function monthReport(data: AppData, month: MonthKey, today: ISODate): MonthReport {
  const kinds = new Map(data.accounts.map((a) => [a.id, a.kind]));
  const spendable = new Set(data.accounts.filter(isSpendable).map((a) => a.id));
  const report = {
    income: 0,
    moneyBack: 0,
    cardRepayments: 0,
    savings: 0,
    investments: 0,
    earmarked: 0,
    netCashFlow: 0,
    adjustments: 0,
  };
  for (const tx of data.transactions) {
    if (monthOf(tx.date) !== month || tx.date > today) continue;
    const cashChange = sum(
      postings(tx)
        .filter((p) => spendable.has(p.accountId))
        .map((p) => p.delta),
    );
    if (tx.kind === 'adjustment') report.adjustments += cashChange;
    else report.netCashFlow += cashChange;

    switch (tx.kind) {
      case 'income':
        report.income += tx.amount;
        break;
      case 'money_back':
        report.moneyBack += tx.amount;
        break;
      case 'card_payment':
        report.cardRepayments += tx.amount;
        break;
      case 'earmark':
        report.earmarked += tx.direction === 'add' ? tx.amount : -tx.amount;
        break;
      case 'transfer':
        for (const { accountId, delta } of postings(tx)) {
          if (kinds.get(accountId) === 'savings') report.savings += delta;
          if (kinds.get(accountId) === 'investment') report.investments += delta;
        }
        break;
    }
  }
  const spending = spendingByCategory(data.transactions, month, today);
  const monthEnd = endOfMonth(month);
  return {
    month,
    ...report,
    expenses: sum(spending.values()),
    byCategory: [...spending]
      .map(([categoryId, amount]) => ({ categoryId, amount }))
      .filter((row) => row.amount !== 0)
      .sort((a, b) => b.amount - a.amount),
    closingBalance: availableCash(
      data.accounts,
      balancesAsOf(data.transactions, monthEnd < today ? monthEnd : today),
    ),
  };
}

/** The month and those before it, oldest first. */
export const trailingReports = (
  data: AppData,
  month: MonthKey,
  count: number,
  today: ISODate,
): MonthReport[] =>
  Array.from({ length: count }, (_, i) =>
    monthReport(data, addMonthsToKey(month, i - count + 1), today),
  );
