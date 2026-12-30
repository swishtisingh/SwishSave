import { currentBills, DUE_SOON_DAYS, isOpen, reservedForBills, type Bill } from './bills';
import { budgetSummary, type BudgetSummary } from './budget';
import { cardSummary } from './cards';
import { daysBetween, monthOf, type ISODate } from './dates';
import { totalEarmarked } from './goals';
import { availableCash, balancesAsOf, isCard } from './ledger';
import { formatINR, sumBy, type Paise } from './money';
import { coverUntil, nextIncome, type ExpectedIncome } from './planner';
import type { AppData } from './schema';

/** Safe to Spend = Actual Available Cash − Reserved Obligations − Protected Cash Buffer. */
export const safeToSpend = (available: Paise, reserved: Paise, buffer: Paise): Paise =>
  available - reserved - buffer;

export interface Overview {
  available: Paise;
  reservedBills: Paise;
  reservedGoals: Paise;
  reserved: Paise;
  buffer: Paise;
  safe: Paise;
  /** Bills due before the next income that nothing has been set aside for. */
  unfunded: Paise;
  unfundedUntil: ISODate;
  /** What safe-to-spend would become once those are covered. */
  safeAfterBills: Paise;
  bills: Bill[];
  budget: BudgetSummary | null;
  income: ExpectedIncome | null;
  cardOutstanding: Paise;
  health: Health;
}

export type HealthLevel = 'on_track' | 'careful' | 'action';
export interface Health {
  level: HealthLevel;
  /** Each rule that fired, in plain words. */
  reasons: string[];
}

/** Fixed, inspectable rules. The most serious one that fires sets the status. */
export function assessHealth(input: {
  safe: Paise;
  safeAfterBills: Paise;
  bills: Bill[];
  budget: BudgetSummary | null;
  today: ISODate;
}): Health {
  const action: string[] = [];
  const careful: string[] = [];
  const open = input.bills.filter(isOpen);

  if (input.safe < 0) {
    action.push(`You are ${formatINR(-input.safe)} short of your reserves and buffer.`);
  }
  for (const bill of open.filter((b) => b.status === 'overdue')) {
    action.push(`${bill.name} is overdue with ${formatINR(bill.remaining)} left to pay.`);
  }
  if (input.budget?.level === 'over') {
    action.push(`This month's budget is over by ${formatINR(-input.budget.remaining)}.`);
  }

  if (input.safe >= 0 && input.safeAfterBills < 0) {
    careful.push(
      `Bills due before your next income exceed your free cash by ${formatINR(-input.safeAfterBills)}.`,
    );
  }
  for (const bill of open) {
    const days = daysBetween(input.today, bill.dueDate);
    if (bill.status !== 'overdue' && days <= DUE_SOON_DAYS && bill.needed > 0) {
      careful.push(`${bill.name} is due soon and still needs ${formatINR(bill.needed)}.`);
    }
  }
  if (input.budget?.level === 'near') {
    careful.push(`You have used ${input.budget.percent}% of this month's budget.`);
  }
  for (const { envelope, level, remaining } of input.budget?.envelopes ?? []) {
    if (level === 'over') careful.push(`${envelope.name} is over by ${formatINR(-remaining)}.`);
  }

  if (action.length) return { level: 'action', reasons: [...action, ...careful] };
  if (careful.length) return { level: 'careful', reasons: careful };
  return {
    level: 'on_track',
    reasons: ['Nothing is overdue, and bills due soon are covered.'],
  };
}

export function buildOverview(data: AppData, today: ISODate): Overview {
  const available = availableCash(data.accounts, balancesAsOf(data.transactions, today));
  const bills = currentBills(data, today);
  const reservedBills = reservedForBills(bills);
  const reservedGoals = totalEarmarked(data.goals, data.transactions, today);
  const reserved = reservedBills + reservedGoals;
  const buffer = data.settings[0]?.protectedBuffer ?? 0;
  const safe = safeToSpend(available, reserved, buffer);
  const income = nextIncome(data, today);

  const unfundedUntil = coverUntil(income, today);
  const unfunded = sumBy(
    bills.filter((bill) => isOpen(bill) && bill.dueDate <= unfundedUntil),
    (bill) => bill.needed,
  );
  const safeAfterBills = safe - unfunded;
  const budget = budgetSummary(data.budgets, data.transactions, monthOf(today), today);
  return {
    available,
    reservedBills,
    reservedGoals,
    reserved,
    buffer,
    safe,
    unfunded,
    unfundedUntil,
    safeAfterBills,
    bills,
    budget,
    income,
    cardOutstanding: sumBy(data.accounts.filter(isCard), (card) =>
      Math.max(0, cardSummary(card, data.transactions, data.statements, today).outstanding),
    ),
    health: assessHealth({ safe, safeAfterBills, bills, budget, today }),
  };
}
