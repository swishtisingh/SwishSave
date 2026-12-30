import {
  addDays,
  addMonthsToKey,
  dateInMonth,
  monthOf,
  nextDayOfMonth,
  type ISODate,
} from './dates';
import { postings } from './ledger';
import { sumBy, type Paise } from './money';
import { statementKey } from './recurrence';
import type { CardAccount, Statement, Transaction, TransactionOf } from './schema';

export interface StatementStatus {
  statement: Statement;
  /** Repayments credited to this statement. */
  paid: Paise;
  /** Refunds posted after the statement, which also reduce what is due. */
  refunds: Paise;
  remainingDue: Paise;
  remainingMinimum: Paise;
  /** Issued before the card's opening balance, which therefore already includes it. */
  beforeTracking: boolean;
  /**
   * Statement amount minus what this ledger shows for that date; 0 when they
   * agree. Always 0 before tracking, when there is nothing to compare with.
   */
  difference: Paise;
}

export interface CardSummary {
  card: CardAccount;
  /** Everything owed. Negative when the card is in credit. */
  outstanding: Paise;
  /** Purchases and charges posted after the latest statement. */
  unbilled: Paise;
  availableLimit: Paise;
  latest: StatementStatus | null;
}

const isPaymentFor = (tx: Transaction, cardId: string): tx is TransactionOf<'card_payment'> =>
  tx.kind === 'card_payment' && tx.cardId === cardId;

export function latestStatement(statements: Statement[], cardId: string, asOf: ISODate) {
  return statements
    .filter((s) => s.cardId === cardId && s.statementDate <= asOf)
    .reduce<Statement | null>(
      (latest, s) => (!latest || s.statementDate > latest.statementDate ? s : latest),
      null,
    );
}

/** Date of the card's opening balance, or null when it was added owing nothing. */
export const openingDate = (transactions: Transaction[], cardId: string): ISODate | null =>
  transactions.find(
    (tx) => tx.kind === 'adjustment' && tx.reason === 'opening' && tx.accountId === cardId,
  )?.date ?? null;

/** Amount owed on the card at the close of a day. */
export function outstandingAsOf(transactions: Transaction[], cardId: string, asOf: ISODate): Paise {
  let balance = 0;
  for (const tx of transactions) {
    if (tx.date > asOf) continue;
    for (const posting of postings(tx)) if (posting.accountId === cardId) balance += posting.delta;
  }
  return balance === 0 ? 0 : -balance;
}

/**
 * What remains due on a statement. A repayment counts when it is dated after the
 * statement or explicitly linked to it. Linking settles same-day cases, where
 * the date alone cannot say which side of the statement a payment falls on.
 */
export function statementStatus(
  statement: Statement,
  transactions: Transaction[],
  asOf: ISODate,
): StatementStatus {
  const { cardId, statementDate } = statement;
  const key = statementKey(statement.id);
  const settles = (tx: Transaction) => tx.link === key || tx.date > statementDate;

  const past = transactions.filter((tx) => tx.date <= asOf);
  const paid = sumBy(
    past.filter((tx) => isPaymentFor(tx, cardId) && settles(tx)),
    (tx) => tx.amount,
  );
  const refunds = sumBy(
    past.filter((tx) => tx.kind === 'refund' && tx.accountId === cardId && tx.date > statementDate),
    (tx) => tx.amount,
  );
  const linkedSameDay = sumBy(
    past.filter((tx) => isPaymentFor(tx, cardId) && tx.link === key && tx.date <= statementDate),
    (tx) => tx.amount,
  );
  const opened = openingDate(transactions, cardId);
  const beforeTracking = opened !== null && opened > statementDate;
  const unpaid = Math.max(0, statement.amount - paid - refunds);
  const recorded = outstandingAsOf(transactions, cardId, statementDate) + linkedSameDay;

  return {
    statement,
    paid,
    refunds,
    // Part of an older statement may have been paid before tracking began, so it
    // can never be more than what is still owed in total.
    remainingDue: beforeTracking
      ? Math.min(unpaid, Math.max(0, outstandingAsOf(transactions, cardId, asOf)))
      : unpaid,
    remainingMinimum: Math.max(0, Math.min(statement.minimumDue, statement.amount) - paid),
    beforeTracking,
    difference: beforeTracking ? 0 : statement.amount - Math.max(0, recorded),
  };
}

export function cardSummary(
  card: CardAccount,
  transactions: Transaction[],
  statements: Statement[],
  asOf: ISODate,
): CardSummary {
  const statement = latestStatement(statements, card.id, asOf);
  const outstanding = outstandingAsOf(transactions, card.id, asOf);
  const latest = statement ? statementStatus(statement, transactions, asOf) : null;
  const unbilled =
    !statement || !latest
      ? Math.max(0, outstanding)
      : latest.beforeTracking
        ? Math.max(0, outstanding - latest.remainingDue)
        : sumBy(transactions, (tx) => {
            if (tx.date > asOf || tx.date <= statement.statementDate) return 0;
            if (tx.kind === 'expense' && tx.accountId === card.id) return tx.amount;
            if (tx.kind === 'card_charge' && tx.cardId === card.id) return tx.amount;
            return 0;
          });
  return {
    card,
    outstanding,
    unbilled,
    availableLimit: card.creditLimit - outstanding,
    latest,
  };
}

/** Due date for a statement: the first due day after the statement date. */
export const dueDateFor = (card: CardAccount, statementDate: ISODate): ISODate =>
  nextDayOfMonth(card.dueDay, addDays(statementDate, 1));

/** Most recent billing date on or before `today`. */
export function lastBillingDate(card: CardAccount, today: ISODate): ISODate {
  const thisMonth = dateInMonth(monthOf(today), card.billingDay);
  return thisMonth <= today
    ? thisMonth
    : dateInMonth(addMonthsToKey(monthOf(today), -1), card.billingDay);
}

/** GST on card interest in India: 18%. */
export const GST_BPS = 1800;

const divideRounded = (numerator: bigint, denominator: bigint): Paise =>
  Number((numerator * 2n + denominator) / (denominator * 2n));

export interface InterestEstimate {
  from: ISODate;
  to: ISODate;
  interest: Paise;
  gst: Paise;
  total: Paise;
}

/**
 * Daily-balance interest estimate over [from, to), using the dates on which the
 * card actually moved: sum(daily balance) x monthly rate x 12 / 365.
 * It assumes the interest-free period has been lost. Issuers differ in detail,
 * so this must always be labelled an estimate.
 */
export function estimateInterest(
  transactions: Transaction[],
  cardId: string,
  monthlyRateBps: number,
  from: ISODate,
  to: ISODate,
): InterestEstimate {
  const changes = new Map<ISODate, Paise>();
  for (const tx of transactions) {
    for (const posting of postings(tx)) {
      if (posting.accountId !== cardId || tx.date >= to) continue;
      const day = tx.date < from ? from : tx.date;
      changes.set(day, (changes.get(day) ?? 0) - posting.delta);
    }
  }
  let owed = 0;
  let paiseDays = 0n;
  for (let day = from; day < to; day = addDays(day, 1)) {
    owed += changes.get(day) ?? 0;
    if (owed > 0) paiseDays += BigInt(owed);
  }
  const interest = divideRounded(paiseDays * BigInt(monthlyRateBps) * 12n, 10_000n * 365n);
  const gst = divideRounded(BigInt(interest) * BigInt(GST_BPS), 10_000n);
  return { from, to, interest, gst, total: interest + gst };
}

/** Where interest starts for the current cycle: just after the statement before last. */
export function interestStart(
  cardId: string,
  statements: Statement[],
  transactions: Transaction[],
  asOf: ISODate,
): ISODate {
  const dates = statements
    .filter((s) => s.cardId === cardId && s.statementDate <= asOf)
    .map((s) => s.statementDate)
    .sort();
  const previous = dates.at(-2);
  if (previous) return addDays(previous, 1);
  return transactions
    .filter((tx) => postings(tx).some((p) => p.accountId === cardId))
    .reduce((earliest, tx) => (tx.date < earliest ? tx.date : earliest), asOf);
}
