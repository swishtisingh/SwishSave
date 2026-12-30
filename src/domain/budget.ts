import type { CategoryId } from './categories';
import { addMonthsToKey, dayOf, daysInMonth, monthOf, type ISODate, type MonthKey } from './dates';
import { spendingByCategory } from './ledger';
import { percentOf, sum, sumBy, type Paise } from './money';
import type { Budget, Envelope, Transaction } from './schema';

export type BudgetLevel = 'ok' | 'watch' | 'near' | 'over';

export interface EnvelopeStatus {
  envelope: Envelope;
  carriedIn: Paise;
  available: Paise;
  spent: Paise;
  remaining: Paise;
  percent: number;
  level: BudgetLevel;
}

export interface BudgetSummary {
  month: MonthKey;
  envelopes: EnvelopeStatus[];
  allocated: Paise;
  available: Paise;
  spent: Paise;
  remaining: Paise;
  percent: number;
  level: BudgetLevel;
  /** Spending this month in categories no envelope covers, such as rent. */
  outside: Paise;
  daysLeft: number;
  /** Remaining divided by the days left, rounded down to a whole paisa. */
  dailyAllowance: Paise;
}

export function budgetLevel(spent: Paise, available: Paise): BudgetLevel {
  if (spent > available) return 'over';
  if (spent <= 0) return 'ok';
  // Compared as integers, so exactly 75% and 90% trigger.
  if (spent * 100 >= available * 90) return 'near';
  if (spent * 100 >= available * 75) return 'watch';
  return 'ok';
}

/** Days still available to spend in a month, counting today. */
export function daysLeftIn(month: MonthKey, today: ISODate): number {
  const current = monthOf(today);
  if (month < current) return 0;
  return month > current ? daysInMonth(month) : daysInMonth(month) - dayOf(today) + 1;
}

function envelopeStatuses(
  budgets: ReadonlyMap<MonthKey, Budget>,
  transactions: Transaction[],
  month: MonthKey,
  today: ISODate,
): EnvelopeStatus[] {
  const budget = budgets.get(month);
  if (!budget) return [];
  const previousMonth = addMonthsToKey(month, -1);
  const needsPrevious = budgets.get(previousMonth)?.envelopes.some((e) => e.rollover);
  const previous = needsPrevious
    ? new Map(
        envelopeStatuses(budgets, transactions, previousMonth, today).map((s) => [
          s.envelope.id,
          s,
        ]),
      )
    : null;
  const spending = spendingByCategory(transactions, month, today);

  return budget.envelopes.map((envelope) => {
    const before = previous?.get(envelope.id);
    // Only unspent money rolls over. Overspending stays visible in its own month.
    const carriedIn = before?.envelope.rollover ? Math.max(0, before.remaining) : 0;
    const available = envelope.allocation + carriedIn;
    const spent = sum(envelope.categoryIds.map((id) => spending.get(id) ?? 0));
    return {
      envelope,
      carriedIn,
      available,
      spent,
      remaining: available - spent,
      percent: percentOf(spent, available),
      level: budgetLevel(spent, available),
    };
  });
}

export function budgetSummary(
  budgets: Budget[],
  transactions: Transaction[],
  month: MonthKey,
  today: ISODate,
): BudgetSummary | null {
  const byMonth = new Map(budgets.map((b) => [b.id, b]));
  if (!byMonth.has(month)) return null;
  const envelopes = envelopeStatuses(byMonth, transactions, month, today);
  const available = sumBy(envelopes, (e) => e.available);
  const spent = sumBy(envelopes, (e) => e.spent);
  const remaining = available - spent;
  const daysLeft = daysLeftIn(month, today);
  return {
    month,
    envelopes,
    allocated: sumBy(envelopes, (e) => e.envelope.allocation),
    available,
    spent,
    remaining,
    percent: percentOf(spent, available),
    level: budgetLevel(spent, available),
    outside: sum(spendingByCategory(transactions, month, today).values()) - spent,
    daysLeft,
    dailyAllowance: daysLeft > 0 && remaining > 0 ? Math.floor(remaining / daysLeft) : 0,
  };
}

/** Moves allocation between envelopes. The budget total cannot change. */
export function reallocate(budget: Budget, fromId: string, toId: string, amount: Paise): Budget {
  const from = budget.envelopes.find((e) => e.id === fromId);
  const to = budget.envelopes.find((e) => e.id === toId);
  if (!from || !to || from === to) throw new Error('Choose two different envelopes.');
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error('Enter an amount above zero.');
  if (amount > from.allocation) throw new Error(`${from.name} does not have that much allocated.`);
  return {
    ...budget,
    envelopes: budget.envelopes.map((e) =>
      e === from
        ? { ...e, allocation: e.allocation - amount }
        : e === to
          ? { ...e, allocation: e.allocation + amount }
          : e,
    ),
  };
}

const TEMPLATE: { id: string; name: string; share: number; categoryIds: CategoryId[] }[] = [
  {
    id: 'food',
    name: 'Groceries and healthy food',
    share: 9000,
    categoryIds: ['groceries', 'fruits_protein'],
  },
  { id: 'travel', name: 'Office travel', share: 3000, categoryIds: ['office_travel'] },
  {
    id: 'utilities',
    name: 'Utilities',
    share: 1500,
    categoryIds: ['electricity', 'internet', 'gas', 'water'],
  },
  {
    id: 'household',
    name: 'Essential household purchases',
    share: 3000,
    categoryIds: ['household_setup'],
  },
  {
    id: 'contingency',
    name: 'Medical and personal contingency',
    share: 3500,
    categoryIds: ['medical', 'personal_care'],
  },
];
export const TEMPLATE_TOTAL: Paise = 20_000_00;

/** The starter budget, scaled to a total. Rounding is absorbed by the last envelope. */
export function templateBudget(month: MonthKey, total: Paise = TEMPLATE_TOTAL): Budget {
  let left = total;
  return {
    id: month,
    envelopes: TEMPLATE.map(({ share, ...envelope }, index) => {
      const allocation =
        index === TEMPLATE.length - 1
          ? left
          : Number((BigInt(total) * BigInt(share)) / 20_000n / 100n) * 100;
      left -= allocation;
      return { ...envelope, allocation, rollover: false };
    }),
  };
}
