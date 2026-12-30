import { integrityErrors } from '@/domain/backup';
import type { Bill } from '@/domain/bills';
import { currentBills } from '@/domain/bills';
import { latestStatement } from '@/domain/cards';
import type { ISODate } from '@/domain/dates';
import { earmarkedFor, goalIdOf } from '@/domain/goals';
import { balancesAsOf, hasHistory, touchesAccount } from '@/domain/ledger';
import type { Paise } from '@/domain/money';
import { allocationEffects, receiveIncome, type ExpectedIncome } from '@/domain/planner';
import { statementKey } from '@/domain/recurrence';
import type {
  Account,
  AllocationLine,
  AppData,
  Budget,
  CardAccount,
  Goal,
  IncomeSource,
  Obligation,
  Occurrence,
  PaymentMethod,
  Settings,
  Statement,
  Transaction,
} from '@/domain/schema';
import { newId, nowISO } from '@/lib/id';
import type { ChangeSet } from './db';
import { applyChanges, type DataStore } from './store';

type Stamp = 'id' | 'createdAt';
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
export type NewTransaction = DistributiveOmit<Transaction, Stamp>;

export const stampTransaction = (tx: NewTransaction): Transaction =>
  ({ ...tx, id: newId(), createdAt: nowISO() }) as Transaction;

/** Opening balance or reconciliation entry; null when there is nothing to change. */
export function adjustmentFor(
  accountId: string,
  delta: Paise,
  date: ISODate,
  reason: 'opening' | 'reconcile',
): Transaction | null {
  if (delta === 0) return null;
  return stampTransaction({
    kind: 'adjustment',
    accountId,
    direction: delta > 0 ? 'increase' : 'decrease',
    amount: Math.abs(delta),
    reason,
    date,
    description: reason === 'opening' ? 'Opening balance' : 'Balance reconciled',
    notes: '',
    link: null,
  });
}

/**
 * Every user operation. Each one works out its complete effect and commits it
 * once, so related records can never be half-updated.
 */
export function createActions(store: DataStore) {
  const data = (): AppData => store.getSnapshot();
  const commit = (changes: ChangeSet) => store.commit(changes);
  const occurrence = (key: string): Occurrence =>
    data().occurrences.find((o) => o.id === key) ?? {
      id: key,
      reserved: 0,
      amount: null,
      closed: false,
    };

  /** Undoes whatever a saved salary plan reserved. */
  function undoPlan(incomeTxId: string): Required<ChangeSet> {
    const plan = data().allocationPlans.find((p) => p.id === incomeTxId);
    if (!plan) return { put: {}, remove: {} };
    const effects = allocationEffects(
      plan,
      { id: plan.id, lines: [] },
      data().occurrences,
      new Map(),
      {
        date: '',
        createdAt: '',
      },
    );
    return {
      put: { occurrences: effects.occurrences },
      remove: { allocationPlans: [plan.id], transactions: effects.removedEarmarkIds },
    };
  }

  return {
    // ── Transactions ──────────────────────────────────────────────────────
    addTransaction: (tx: NewTransaction) =>
      commit({ put: { transactions: [stampTransaction(tx)] } }),
    updateTransaction: (tx: Transaction) => commit({ put: { transactions: [tx] } }),
    /** Deletes an entry and returns a function that puts it, and any salary plan, back. */
    async deleteTransaction(id: string): Promise<() => Promise<void>> {
      const before = data();
      const plan = undoPlan(id);
      const removed = new Set([id, ...(plan.remove.transactions ?? [])]);
      const released = (plan.put.occurrences ?? []).map((after) => ({
        id: after.id,
        amount: (before.occurrences.find((o) => o.id === after.id)?.reserved ?? 0) - after.reserved,
      }));
      await commit({ put: plan.put, remove: { ...plan.remove, transactions: [...removed] } });

      return async () => {
        const changes: ChangeSet = {
          put: {
            transactions: before.transactions.filter((tx) => removed.has(tx.id)),
            allocationPlans: before.allocationPlans.filter((p) => p.id === id),
            // Added to the current value, so a change made since the delete is kept.
            occurrences: released.map(({ id: key, amount }) => {
              const current = occurrence(key);
              return { ...current, reserved: current.reserved + amount };
            }),
          },
        };
        // The account or goal it belonged to may have been deleted in the meantime.
        const now = data();
        if (integrityErrors(applyChanges(now, changes)).length > integrityErrors(now).length) {
          throw new Error('This entry refers to something that no longer exists.');
        }
        await commit(changes);
      };
    },

    // ── Accounts and cards ────────────────────────────────────────────────
    addAccount(account: Account, opening: Paise, today: ISODate) {
      const tx = adjustmentFor(account.id, opening, today, 'opening');
      return commit({ put: { accounts: [account], transactions: tx ? [tx] : [] } });
    },
    saveAccount: (account: Account) => commit({ put: { accounts: [account] } }),
    /** Sets the balance to what the bank shows, recording only the difference. */
    async reconcile(accountId: string, actual: Paise, today: ISODate) {
      const current = balancesAsOf(data().transactions, today).get(accountId) ?? 0;
      const tx = adjustmentFor(accountId, actual - current, today, 'reconcile');
      if (tx) await commit({ put: { transactions: [tx] } });
    },
    /** Unused accounts are deleted; ones with history are archived to keep reports correct. */
    removeAccount(account: Account) {
      const own = data().transactions.filter((tx) => touchesAccount(tx, account.id));
      return hasHistory(data(), account.id)
        ? commit({ put: { accounts: [{ ...account, archived: true }] } })
        : commit({ remove: { accounts: [account.id], transactions: own.map((tx) => tx.id) } });
    },
    /** Records a statement and moves leftover reservations from the one it replaces. */
    saveStatement(statement: Statement, today: ISODate) {
      const previous = latestStatement(
        data().statements.filter((s) => s.id !== statement.id),
        statement.cardId,
        statement.statementDate,
      );
      const isNew = !data().statements.some((s) => s.id === statement.id);
      const held = previous
        ? (currentBills(data(), today).find((b) => b.key === statementKey(previous.id))?.reserved ??
          0)
        : 0;
      const occurrences: Occurrence[] =
        isNew && previous && held > 0
          ? [
              { ...occurrence(statementKey(statement.id)), reserved: held },
              { ...occurrence(statementKey(previous.id)), reserved: 0 },
            ]
          : [];
      return commit({ put: { statements: [statement], occurrences } });
    },
    deleteStatement(id: string) {
      const key = statementKey(id);
      return commit({
        put: {
          transactions: data()
            .transactions.filter((tx) => tx.link === key)
            .map((tx) => ({ ...tx, link: null })),
        },
        remove: { statements: [id], occurrences: [key] },
      });
    },
    /** Corrects a card so its ledger matches the statement on the statement date. */
    async matchStatement(card: CardAccount, statement: Statement, difference: Paise) {
      const tx = adjustmentFor(card.id, -difference, statement.statementDate, 'reconcile');
      if (tx) await commit({ put: { transactions: [tx] } });
    },

    // ── Bills ─────────────────────────────────────────────────────────────
    saveObligation: (obligation: Obligation) => commit({ put: { obligations: [obligation] } }),
    /** Deletes the schedule. Payments already made stay in the ledger. */
    deleteObligation(id: string) {
      const prefix = `obl:${id}:`;
      return commit({
        put: {
          transactions: data()
            .transactions.filter((tx) => tx.link?.startsWith(prefix))
            .map((tx) => ({ ...tx, link: null })),
        },
        remove: {
          obligations: [id],
          occurrences: data()
            .occurrences.filter((o) => o.id.startsWith(prefix))
            .map((o) => o.id),
        },
      });
    },
    /** Sets how much cash is held for a bill from now on. */
    setReserved: (bill: Bill, amount: Paise) =>
      commit({
        put: { occurrences: [{ ...occurrence(bill.key), reserved: amount + bill.paid }] },
      }),
    reserveInFull: (bills: Bill[]) =>
      commit({
        put: {
          occurrences: bills.map((bill) => ({
            ...occurrence(bill.key),
            reserved: bill.remaining + bill.paid,
          })),
        },
      }),
    setBillAmount: (bill: Bill, amount: Paise) =>
      commit({ put: { occurrences: [{ ...occurrence(bill.key), amount }] } }),
    setClosed: (key: string, closed: boolean) =>
      commit({ put: { occurrences: [{ ...occurrence(key), closed }] } }),
    payBill(
      bill: Bill,
      payment: { amount: Paise; date: ISODate; accountId: string; method: PaymentMethod },
    ) {
      const base = {
        date: payment.date,
        amount: payment.amount,
        description: bill.source === 'statement' ? `${bill.name} payment` : bill.name,
        notes: '',
        link: bill.key,
      };
      if (bill.source === 'statement') {
        const tx = stampTransaction({
          ...base,
          kind: 'card_payment',
          fromAccountId: payment.accountId,
          cardId: bill.sourceId,
        });
        return commit({ put: { transactions: [tx] } });
      }
      const tx = stampTransaction({
        ...base,
        kind: 'expense',
        accountId: payment.accountId,
        categoryId: bill.categoryId ?? 'miscellaneous',
        paymentMethod: payment.method,
      });
      // Freeze the amount so changing the bill later does not reopen this one.
      return commit({
        put: {
          transactions: [tx],
          occurrences: [{ ...occurrence(bill.key), amount: bill.amount }],
        },
      });
    },

    // ── Income and salary planning ────────────────────────────────────────
    saveIncomeSource: (source: IncomeSource) => commit({ put: { incomeSources: [source] } }),
    deleteIncomeSource(id: string) {
      const prefix = `inc:${id}:`;
      return commit({
        put: {
          transactions: data()
            .transactions.filter((tx) => tx.link?.startsWith(prefix))
            .map((tx) => ({ ...tx, link: null })),
        },
        remove: {
          incomeSources: [id],
          occurrences: data()
            .occurrences.filter((o) => o.id.startsWith(prefix))
            .map((o) => o.id),
        },
      });
    },
    /** Marks expected income as received and returns the new transaction's id. */
    async receive(expected: ExpectedIncome, amount: Paise, date: ISODate): Promise<string> {
      const tx = receiveIncome(expected.source, expected.key, amount, date, {
        id: newId(),
        createdAt: nowISO(),
      });
      await commit({ put: { transactions: [tx] } });
      return tx.id;
    },
    savePlan(incomeTxId: string, lines: AllocationLine[], today: ISODate) {
      const previous = data().allocationPlans.find((p) => p.id === incomeTxId) ?? null;
      const plan = { id: incomeTxId, lines };
      const paid = new Map(currentBills(data(), today).map((bill) => [bill.key, bill.paid]));
      const effects = allocationEffects(previous, plan, data().occurrences, paid, {
        date: today,
        createdAt: nowISO(),
      });
      return commit({
        put: {
          allocationPlans: [plan],
          occurrences: effects.occurrences,
          transactions: effects.earmarks,
        },
        remove: { transactions: effects.removedEarmarkIds },
      });
    },

    // ── Budgets and goals ─────────────────────────────────────────────────
    saveBudget: (budget: Budget) => commit({ put: { budgets: [budget] } }),
    deleteBudget: (month: string) => commit({ remove: { budgets: [month] } }),
    saveGoal: (goal: Goal) => commit({ put: { goals: [goal] } }),
    /** Deletes a goal. Set-aside money becomes free cash; past transfers stay. */
    deleteGoal(id: string) {
      const own = data().transactions.filter((tx) => goalIdOf(tx) === id);
      return commit({
        put: {
          transactions: own.flatMap((tx) =>
            tx.kind === 'transfer' ? [{ ...tx, goalId: null }] : [],
          ),
        },
        remove: {
          goals: [id],
          transactions: own.filter((tx) => tx.kind === 'earmark').map((tx) => tx.id),
        },
      });
    },
    earmark: (goal: Goal, amount: Paise, direction: 'add' | 'release', date: ISODate) =>
      commit({
        put: {
          transactions: [
            stampTransaction({
              kind: 'earmark',
              goalId: goal.id,
              direction,
              amount,
              date,
              description:
                direction === 'add' ? `Set aside for ${goal.name}` : `Released from ${goal.name}`,
              notes: '',
              link: null,
            }),
          ],
        },
      }),
    /**
     * Moves money between accounts for a goal. Money already set aside is used
     * first, so moving it to savings does not count towards the goal twice.
     */
    transferForGoal(
      goal: Goal,
      transfer: { amount: Paise; date: ISODate; fromAccountId: string; toAccountId: string },
      isDeposit: boolean,
    ) {
      const base = { date: transfer.date, notes: '', link: null };
      const transactions = [
        stampTransaction({
          ...base,
          kind: 'transfer',
          amount: transfer.amount,
          fromAccountId: transfer.fromAccountId,
          toAccountId: transfer.toAccountId,
          goalId: goal.id,
          description: isDeposit ? `To ${goal.name}` : `From ${goal.name}`,
        }),
      ];
      const release = Math.min(
        transfer.amount,
        Math.max(0, earmarkedFor(data().transactions, goal.id, transfer.date)),
      );
      if (isDeposit && release > 0) {
        transactions.push(
          stampTransaction({
            ...base,
            kind: 'earmark',
            goalId: goal.id,
            direction: 'release',
            amount: release,
            description: `Set-aside money moved for ${goal.name}`,
          }),
        );
      }
      return commit({ put: { transactions } });
    },

    // ── App ───────────────────────────────────────────────────────────────
    updateSettings: (patch: Partial<Omit<Settings, 'id'>>) =>
      commit({ put: { settings: [{ ...data().settings[0]!, ...patch }] } }),
    commit,
    replaceAll: (next: AppData) => store.replaceAll(next),
  };
}

export type Actions = ReturnType<typeof createActions>;
