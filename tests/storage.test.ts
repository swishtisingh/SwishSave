import 'fake-indexeddb/auto';
import { forceCloseDatabase } from 'fake-indexeddb';
import { describe, expect, it, vi } from 'vitest';
import { createActions } from '@/data/actions';
import { openRepository } from '@/data/db';
import { createStore } from '@/data/store';
import { createBackup, parseBackup } from '@/domain/backup';
import { currentBills } from '@/domain/bills';
import { goalProgress } from '@/domain/goals';
import { buildOverview } from '@/domain/overview';
import type { AllocationLine, AppData } from '@/domain/schema';
import {
  TODAY,
  appData,
  incomeSource,
  obligation,
  opening,
  purchase,
  rupees,
  statement,
  testCard,
  testGoal,
  tx,
} from './fixtures';

/** Deliberately untyped, because these tests corrupt it. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;

const sample = (): AppData =>
  appData({
    transactions: [opening('bank', rupees(50_000)), purchase('card', 12_345)],
    obligations: [obligation()],
    incomeSources: [incomeSource()],
    goals: [testGoal()],
    statements: [statement()],
  });
const roundTrip = (change: (data: Loose) => void) => {
  const backup = JSON.parse(JSON.stringify(createBackup(sample(), 'now')));
  change(backup.data);
  return parseBackup(JSON.stringify(backup));
};

describe('import and export validation', () => {
  it('round-trips without loss', () => {
    const data = sample();
    const result = parseBackup(JSON.stringify(createBackup(data, 'now')));
    expect(result.ok && result.backup.data).toEqual(data);
  });
  it('rejects files that are not backups', () => {
    expect(parseBackup('{oops').ok).toBe(false);
    expect(parseBackup('null').ok).toBe(false);
    expect(parseBackup('{"app":"Other","version":1,"exportedAt":"x","data":{}}').ok).toBe(false);
    const future = { ...createBackup(sample(), 'now'), version: 99 };
    expect(parseBackup(JSON.stringify(future)).ok).toBe(false);
  });
  it.each<[string, (data: Loose) => void]>([
    ['fractional paise', (d) => (d.transactions[0].amount = 10.5)],
    ['amounts stored as text', (d) => (d.transactions[0].amount = '100')],
    ['negative amounts', (d) => (d.transactions[0].amount = -1)],
    ['missing dates', (d) => delete d.transactions[0].date],
    ['impossible dates', (d) => (d.transactions[0].date = '2030-02-30')],
    ['unknown categories', (d) => (d.transactions[1].categoryId = 'yachts')],
    ['duplicate ids', (d) => d.transactions.push(d.transactions[0])],
    ['references to missing accounts', (d) => (d.transactions[0].accountId = 'ghost')],
    ['salary paid into a card', (d) => (d.incomeSources[0].accountId = 'card')],
    ['statements due before issue', (d) => (d.statements[0].dueDate = '2029-01-01')],
    ['missing stores', (d) => delete d.goals],
    ['missing settings', (d) => (d.settings = [])],
  ])('rejects %s', (_, change) => {
    expect(roundTrip(change).ok).toBe(false);
  });
});

let database = 0;
async function setup(data: AppData) {
  const name = `test-${++database}`;
  const store = await createStore(await openRepository(name), null);
  await store.replaceAll(data);
  const reload = async () => (await createStore(await openRepository(name), null)).getSnapshot();
  return { store, actions: createActions(store), reload };
}

describe('persisted operations', () => {
  it('survives a restart', async () => {
    const { actions, store, reload } = await setup(sample());
    await actions.updateSettings({ protectedBuffer: 500 });
    expect((await reload()).settings).toEqual(store.getSnapshot().settings);
    expect((await reload()).transactions).toHaveLength(2);
  });
  it('writes nothing at all if one record in a change fails', async () => {
    const { actions, store, reload } = await setup(sample());
    const broken = { ...testGoal({ id: 'x' }), oops: () => 0 };
    await expect(
      actions.commit({ put: { transactions: [purchase('bank', 1)], goals: [broken] } }),
    ).rejects.toThrow();
    expect(store.getSnapshot().transactions).toHaveLength(2);
    expect((await reload()).transactions).toHaveLength(2);
  });
  it('reconciles to the exact balance using only the difference', async () => {
    const { actions, store } = await setup(sample());
    await actions.reconcile('bank', rupees(49_999.5), TODAY);
    expect(store.getSnapshot().transactions.at(-1)).toMatchObject({
      kind: 'adjustment',
      direction: 'decrease',
      amount: 50,
    });
    expect(buildOverview(store.getSnapshot(), TODAY).available).toBe(rupees(49_999.5));
  });
  it('fully reverses a salary plan when the salary is deleted', async () => {
    const { actions, store } = await setup(sample());
    const before = buildOverview(store.getSnapshot(), TODAY);
    const id = await actions.receive(before.income!, rupees(50_000), TODAY);
    const line = (key: string, target: AllocationLine['target']): AllocationLine => ({
      id: key,
      label: key,
      bucket: 'essential',
      amount: rupees(5000),
      target,
    });
    await actions.savePlan(
      id,
      [
        line('a', { type: 'bill', key: 'obl:rent:2030-01-20' }),
        line('b', { type: 'goal', goalId: 'emergency' }),
      ],
      TODAY,
    );
    const planned = buildOverview(store.getSnapshot(), TODAY);
    expect(planned.available).toBe(before.available + rupees(50_000));
    expect(planned.reserved).toBe(rupees(10_000));
    await actions.deleteTransaction(id);
    const after = buildOverview(store.getSnapshot(), TODAY);
    expect(after).toMatchObject({ available: before.available, reserved: 0 });
    expect(store.getSnapshot().allocationPlans).toEqual([]);
  });
  it('restores a deleted salary with its plan, keeping changes made since', async () => {
    const { actions, store, reload } = await setup(sample());
    const income = buildOverview(store.getSnapshot(), TODAY).income!;
    const id = await actions.receive(income, rupees(50_000), TODAY);
    const key = 'obl:rent:2030-01-20';
    const line = { label: 'x', bucket: 'essential' as const, amount: rupees(5000) };
    await actions.savePlan(
      id,
      [
        { ...line, id: 'a', target: { type: 'bill', key } },
        { ...line, id: 'b', target: { type: 'goal', goalId: 'emergency' } },
      ],
      TODAY,
    );
    const before = buildOverview(store.getSnapshot(), TODAY);
    const undo = await actions.deleteTransaction(id);
    const rent = currentBills(store.getSnapshot(), TODAY).find((b) => b.key === key)!;
    await actions.setReserved(rent, rupees(100));
    await undo();
    const after = buildOverview(store.getSnapshot(), TODAY);
    expect(after.available).toBe(before.available);
    expect(after.reserved).toBe(before.reserved + rupees(100));
    expect((await reload()).allocationPlans).toHaveLength(1);
    expect(parseBackup(JSON.stringify(createBackup(await reload(), 'now'))).ok).toBe(true);
  });
  it('refuses to restore an entry whose account has since been deleted', async () => {
    const { actions, store } = await setup(sample());
    const cash = { ...store.getSnapshot().accounts.find((a) => a.id === 'bank')!, id: 'spare' };
    await actions.addAccount(cash, 0, TODAY);
    const entry = purchase('spare', 100);
    await actions.commit({ put: { transactions: [entry] } });
    const undo = await actions.deleteTransaction(entry.id);
    await actions.removeAccount(cash);
    await expect(undo()).rejects.toThrow();
    expect(store.getSnapshot().transactions.some((t) => t.id === entry.id)).toBe(false);
  });
  it.each([
    ['is reported as closed', (db: IDBDatabase) => forceCloseDatabase(db as never)],
    ['closes silently', (db: IDBDatabase) => db.close()],
  ])('keeps saving after the connection %s', async (_, drop) => {
    const { actions, reload } = await setup(sample());
    const spy = vi.spyOn(IDBDatabase.prototype, 'transaction');
    await actions.updateSettings({ protectedBuffer: 1 });
    const db = spy.mock.contexts[0] as IDBDatabase;
    spy.mockRestore();
    drop(db);
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(() => db.transaction('settings')).toThrow();
    await actions.updateSettings({ protectedBuffer: 777 });
    expect((await reload()).settings[0]!.protectedBuffer).toBe(777);
  });
  it('pays a card bill without creating spending', async () => {
    const { actions, store } = await setup(sample());
    const bill = currentBills(store.getSnapshot(), TODAY).find((b) => b.source === 'statement')!;
    await actions.setReserved(bill, bill.remaining);
    const safe = buildOverview(store.getSnapshot(), TODAY).safe;
    await actions.payBill(bill, {
      amount: rupees(3000),
      date: TODAY,
      accountId: 'bank',
      method: 'upi',
    });
    const paid = currentBills(store.getSnapshot(), TODAY).find((b) => b.source === 'statement')!;
    expect(paid).toMatchObject({
      remaining: rupees(5000),
      reserved: rupees(5000),
      status: 'partial',
    });
    expect(buildOverview(store.getSnapshot(), TODAY).safe).toBe(safe);
  });
  it('moves set-aside goal money to savings without counting it twice', async () => {
    const { actions, store } = await setup(sample());
    const goal = testGoal();
    await actions.earmark(goal, rupees(4000), 'add', TODAY);
    const safe = buildOverview(store.getSnapshot(), TODAY).safe;
    await actions.transferForGoal(
      goal,
      { amount: rupees(4000), date: TODAY, fromAccountId: 'bank', toAccountId: 'savings' },
      true,
    );
    const data = store.getSnapshot();
    expect(goalProgress(goal, data.transactions, data.accounts, TODAY)).toMatchObject({
      saved: rupees(4000),
      earmarked: 0,
    });
    expect(buildOverview(data, TODAY).safe).toBe(safe);
  });
  it('archives accounts with history and deletes unused ones', async () => {
    const { actions, store } = await setup(sample());
    await actions.removeAccount(testCard());
    await actions.removeAccount(appData().accounts[1]!);
    const { accounts } = store.getSnapshot();
    expect(accounts.find((a) => a.id === 'card')?.archived).toBe(true);
    expect(accounts.some((a) => a.id === 'savings')).toBe(false);
  });
  it('leaves valid, exportable data after every delete', async () => {
    const data = sample();
    data.transactions.push(
      tx({
        kind: 'transfer',
        fromAccountId: 'bank',
        toAccountId: 'savings',
        goalId: 'emergency',
        amount: 5,
      }),
      tx({ kind: 'earmark', goalId: 'emergency', direction: 'add', amount: 5 }),
    );
    const { actions, store } = await setup(data);
    await actions.deleteGoal('emergency');
    await actions.deleteObligation('rent');
    await actions.deleteIncomeSource('job');
    await actions.deleteStatement('jan');
    const result = parseBackup(JSON.stringify(createBackup(store.getSnapshot(), 'now')));
    expect(result.ok).toBe(true);
  });
});
