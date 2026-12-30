import { addMonthsToKey, daysBetween, monthOf, type ISODate } from './dates';
import { isSpendable } from './ledger';
import { percentOf, sumBy, type Paise } from './money';
import type { Account, Goal, Transaction } from './schema';

export interface GoalProgress {
  goal: Goal;
  saved: Paise;
  /** The part of `saved` that is still sitting in a spendable account. */
  earmarked: Paise;
  remaining: Paise | null;
  percent: number | null;
  thisMonth: Paise;
  milestoneReached: boolean;
  /** Needed each month to reach the target on time. */
  requiredMonthly: Paise | null;
}

/** Signed effect of a transaction on a goal. Moving money back to spendable cash is a withdrawal. */
export function goalDelta(tx: Transaction, spendable: ReadonlySet<string>): Paise {
  if (tx.kind === 'earmark') return tx.direction === 'add' ? tx.amount : -tx.amount;
  if (tx.kind === 'transfer' && tx.goalId) {
    return spendable.has(tx.toAccountId) ? -tx.amount : tx.amount;
  }
  return 0;
}

export const goalIdOf = (tx: Transaction): string | null =>
  tx.kind === 'earmark' || tx.kind === 'transfer' ? tx.goalId : null;

export function earmarkedFor(transactions: Transaction[], goalId: string, asOf: ISODate): Paise {
  return sumBy(transactions, (tx) =>
    tx.kind === 'earmark' && tx.goalId === goalId && tx.date <= asOf
      ? tx.direction === 'add'
        ? tx.amount
        : -tx.amount
      : 0,
  );
}

export function goalProgress(
  goal: Goal,
  transactions: Transaction[],
  accounts: Account[],
  today: ISODate,
): GoalProgress {
  const spendable = new Set(accounts.filter(isSpendable).map((a) => a.id));
  const own = transactions.filter((tx) => goalIdOf(tx) === goal.id && tx.date <= today);
  const saved = goal.initialSaved + sumBy(own, (tx) => goalDelta(tx, spendable));
  const month = monthOf(today);
  const remaining = goal.target === null ? null : Math.max(0, goal.target - saved);

  let requiredMonthly: Paise | null = null;
  if (remaining !== null && goal.targetDate && daysBetween(today, goal.targetDate) >= 0) {
    let months = 1;
    while (addMonthsToKey(month, months) <= monthOf(goal.targetDate) && months < 1200) months++;
    requiredMonthly = Math.ceil(remaining / months);
  }
  return {
    goal,
    saved,
    earmarked: earmarkedFor(own, goal.id, today),
    remaining,
    percent:
      goal.target === null ? null : Math.min(100, Math.max(0, percentOf(saved, goal.target))),
    thisMonth: sumBy(
      own.filter((tx) => monthOf(tx.date) === month),
      (tx) => goalDelta(tx, spendable),
    ),
    milestoneReached: goal.milestone !== null && saved >= goal.milestone,
    requiredMonthly,
  };
}

export const totalEarmarked = (goals: Goal[], transactions: Transaction[], asOf: ISODate): Paise =>
  sumBy(goals, (goal) => Math.max(0, earmarkedFor(transactions, goal.id, asOf)));
