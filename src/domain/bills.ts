import { latestStatement, statementStatus } from './cards';
import type { CategoryId } from './categories';
import { addDays, daysBetween, type ISODate } from './dates';
import { isCard } from './ledger';
import { clamp, sumBy, type Paise } from './money';
import { obligationKey, occurrencesBetween, statementKey } from './recurrence';
import type { AppData, Obligation } from './schema';

export type BillStatus = 'paid' | 'closed' | 'overdue' | 'partial' | 'due_soon' | 'upcoming';

export interface Bill {
  /** Occurrence key; also the `link` on any transaction that pays it. */
  key: string;
  source: 'obligation' | 'statement';
  sourceId: string;
  kind: Obligation['kind'] | 'card';
  name: string;
  dueDate: ISODate;
  amount: Paise;
  paid: Paise;
  remaining: Paise;
  /** Cash currently set aside, never more than what is still due. */
  reserved: Paise;
  /** Still to be found: remaining minus reserved. */
  needed: Paise;
  minimumDue: Paise | null;
  categoryId: CategoryId | null;
  status: BillStatus;
}

export const DUE_SOON_DAYS = 7;
export const BILL_HORIZON_DAYS = 45;

export const isOpen = (bill: Bill) => bill.status !== 'paid' && bill.status !== 'closed';

type BillInput = Pick<Bill, 'key' | 'source' | 'sourceId' | 'kind' | 'name' | 'dueDate'> &
  Pick<Bill, 'amount' | 'paid' | 'remaining' | 'minimumDue' | 'categoryId'> & {
    rawReserved: Paise;
    closed: boolean;
    today: ISODate;
  };

function toBill({ rawReserved, closed, today, ...bill }: BillInput): Bill {
  // Paying a bill uses up its own reservation first, so cash and reserve fall
  // together and safe-to-spend does not change.
  const reserved = closed ? 0 : clamp(rawReserved - bill.paid, 0, bill.remaining);
  const status: BillStatus = closed
    ? 'closed'
    : bill.remaining === 0
      ? 'paid'
      : bill.dueDate < today
        ? 'overdue'
        : bill.paid > 0
          ? 'partial'
          : daysBetween(today, bill.dueDate) <= DUE_SOON_DAYS
            ? 'due_soon'
            : 'upcoming';
  return { ...bill, reserved, needed: closed ? 0 : bill.remaining - reserved, status };
}

/** Every bill due up to `until`: recurring obligations plus each card's latest statement. */
export function billsUntil(data: AppData, today: ISODate, until: ISODate): Bill[] {
  const state = new Map(data.occurrences.map((o) => [o.id, o]));
  const paidByKey = new Map<string, Paise>();
  for (const tx of data.transactions) {
    if (tx.link && tx.kind === 'expense' && tx.date <= today) {
      paidByKey.set(tx.link, (paidByKey.get(tx.link) ?? 0) + tx.amount);
    }
  }

  const bills: Bill[] = [];
  for (const obligation of data.obligations) {
    for (const dueDate of occurrencesBetween(obligation, obligation.startDate, until)) {
      const key = obligationKey(obligation.id, dueDate);
      const occurrence = state.get(key);
      const amount = occurrence?.amount ?? obligation.amount;
      const paid = paidByKey.get(key) ?? 0;
      bills.push(
        toBill({
          key,
          source: 'obligation',
          sourceId: obligation.id,
          kind: obligation.kind,
          name: obligation.name,
          dueDate,
          amount,
          paid,
          remaining: Math.max(0, amount - paid),
          minimumDue: null,
          categoryId: obligation.categoryId,
          rawReserved: occurrence?.reserved ?? 0,
          closed: occurrence?.closed ?? false,
          today,
        }),
      );
    }
  }
  for (const card of data.accounts.filter(isCard)) {
    // An older unpaid statement is already included in the newer one.
    const statement = latestStatement(data.statements, card.id, today);
    if (!statement || statement.dueDate > until) continue;
    const { paid, refunds, remainingDue } = statementStatus(statement, data.transactions, today);
    const occurrence = state.get(statementKey(statement.id));
    bills.push(
      toBill({
        key: statementKey(statement.id),
        source: 'statement',
        sourceId: card.id,
        kind: 'card',
        name: card.name,
        dueDate: statement.dueDate,
        amount: Math.max(0, statement.amount - refunds),
        paid,
        remaining: remainingDue,
        minimumDue: statement.minimumDue,
        categoryId: null,
        rawReserved: occurrence?.reserved ?? 0,
        closed: occurrence?.closed ?? false,
        today,
      }),
    );
  }
  return bills.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.name.localeCompare(b.name));
}

/** Bills due soon, stretched to cover anything further out that already holds a reservation. */
export function currentBills(data: AppData, today: ISODate): Bill[] {
  let until = addDays(today, BILL_HORIZON_DAYS);
  for (const { id, reserved } of data.occurrences) {
    const due = id.startsWith('obl:') ? id.slice(-10) : '';
    if (reserved > 0 && due > until) until = due;
  }
  for (const s of data.statements) if (s.dueDate > until) until = s.dueDate;
  return billsUntil(data, today, until);
}

export const reservedForBills = (bills: Bill[]): Paise =>
  sumBy(bills.filter(isOpen), (bill) => bill.reserved);
