import { describe, expect, it } from 'vitest';
import { billsUntil, currentBills } from '@/domain/bills';
import { calendarEvents } from '@/domain/calendar';
import { goalProgress } from '@/domain/goals';
import { buildOverview, safeToSpend } from '@/domain/overview';
import {
  allocationEffects,
  expectedIncome,
  planSummary,
  receiveIncome,
  suggestLines,
} from '@/domain/planner';
import { occurrencesBetween } from '@/domain/recurrence';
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
  testGoal,
  tx,
} from './fixtures';

const RENT = 'obl:rent:2030-01-20';
const reserve = (id: string, amount: number) => ({
  id,
  reserved: amount,
  amount: null,
  closed: false,
});
const withBuffer = (data: AppData, protectedBuffer: number): AppData => ({
  ...data,
  settings: [{ ...data.settings[0]!, protectedBuffer }],
});

describe('safe to spend', () => {
  it('is cash minus reserves minus buffer, and may be negative', () => {
    expect(safeToSpend(10_000, 6000, 1000)).toBe(3000);
    expect(safeToSpend(5000, 6000, 1000)).toBe(-2000);
    expect(safeToSpend(-500, 0, 0)).toBe(-500);
  });
  it('subtracts bill reservations and goal money, and excludes expected income', () => {
    const data = withBuffer(
      appData({
        transactions: [
          opening('bank', rupees(30_000)),
          tx({ kind: 'earmark', goalId: 'emergency', direction: 'add', amount: rupees(2000) }),
        ],
        obligations: [obligation()],
        occurrences: [reserve(RENT, rupees(6000))],
        incomeSources: [incomeSource()],
        goals: [testGoal()],
      }),
      rupees(5000),
    );
    const overview = buildOverview(data, TODAY);
    expect(overview).toMatchObject({
      available: rupees(30_000),
      reserved: rupees(8000),
      safe: rupees(17_000),
      unfunded: rupees(4000),
      safeAfterBills: rupees(13_000),
    });
    expect(overview.income?.amount).toBe(rupees(50_000));
  });
  it('does not change when a fully reserved bill is paid', () => {
    const before = appData({
      transactions: [opening('bank', rupees(30_000))],
      obligations: [obligation()],
      occurrences: [reserve(RENT, rupees(10_000))],
    });
    const paid = purchase('bank', rupees(10_000), { categoryId: 'rent', link: RENT });
    const after = { ...before, transactions: [...before.transactions, paid] };
    expect(buildOverview(after, TODAY).safe).toBe(buildOverview(before, TODAY).safe);
    expect(buildOverview(after, TODAY).reserved).toBe(0);
  });
  it('requires action when negative or overdue', () => {
    const data = appData({
      transactions: [opening('bank', rupees(100))],
      obligations: [obligation({ startDate: '2030-01-10', frequency: 'once' })],
      occurrences: [reserve('obl:rent:2030-01-10', rupees(10_000))],
    });
    const { health } = buildOverview(data, TODAY);
    expect(health.level).toBe('action');
    expect(health.reasons).toHaveLength(2);
    expect(buildOverview(appData(), TODAY).health.level).toBe('on_track');
  });
});

describe('recurring obligations', () => {
  const dates = (
    frequency: 'weekly' | 'monthly' | 'quarterly' | 'yearly' | 'once',
    start: string,
    to: string,
  ) => occurrencesBetween({ frequency, startDate: start, endDate: null }, start, to);
  it('returns to the 31st after shorter months', () => {
    expect(dates('monthly', '2030-01-31', '2030-04-30')).toEqual([
      '2030-01-31',
      '2030-02-28',
      '2030-03-31',
      '2030-04-30',
    ]);
  });
  it('supports every frequency', () => {
    expect(dates('weekly', '2030-01-28', '2030-02-11')).toEqual([
      '2030-01-28',
      '2030-02-04',
      '2030-02-11',
    ]);
    expect(dates('quarterly', '2030-11-30', '2031-05-31')).toEqual([
      '2030-11-30',
      '2031-02-28',
      '2031-05-30',
    ]);
    expect(dates('yearly', '2028-02-29', '2030-12-31')).toEqual([
      '2028-02-29',
      '2029-02-28',
      '2030-02-28',
    ]);
    expect(dates('once', '2030-01-01', '2031-01-01')).toEqual(['2030-01-01']);
  });
  it('stops at the end date', () => {
    const schedule = {
      frequency: 'monthly' as const,
      startDate: '2030-01-20',
      endDate: '2030-02-20',
    };
    expect(occurrencesBetween(schedule, '2030-01-01', '2030-12-31')).toHaveLength(2);
  });
  it('uses the reservation first on a partial payment', () => {
    const data = appData({
      obligations: [obligation()],
      occurrences: [reserve(RENT, rupees(5000))],
      transactions: [purchase('bank', rupees(4000), { link: RENT })],
    });
    expect(currentBills(data, TODAY)[0]).toMatchObject({
      status: 'partial',
      paid: rupees(4000),
      remaining: rupees(6000),
      reserved: rupees(1000),
      needed: rupees(5000),
    });
  });
  it('keeps a paid occurrence paid after the bill amount changes', () => {
    const data = appData({
      obligations: [obligation({ amount: rupees(12_000) })],
      occurrences: [{ ...reserve(RENT, 0), amount: rupees(10_000) }],
      transactions: [purchase('bank', rupees(10_000), { link: RENT })],
    });
    const bills = billsUntil(data, TODAY, '2030-02-28');
    expect(bills.map((b) => [b.status, b.amount])).toEqual([
      ['paid', rupees(10_000)],
      ['upcoming', rupees(12_000)],
    ]);
  });
  it('appears in the calendar alongside salary and card dates', () => {
    const data = appData({
      obligations: [obligation()],
      incomeSources: [incomeSource()],
      statements: [statement()],
    });
    expect(calendarEvents(data, '2030-01', TODAY).map((e) => e.type)).toEqual([
      'bill',
      'card',
      'income',
    ]);
    expect(calendarEvents(data, '2030-02', TODAY).find((e) => e.type === 'card')?.predicted).toBe(
      true,
    );
  });
});

describe('expected income', () => {
  const meta = { id: 'received', createdAt: '' };
  const KEY = 'inc:job:2030-01-31';
  it('leaves the expected list once received', () => {
    const data = appData({ incomeSources: [incomeSource()] });
    expect(expectedIncome(data, TODAY, '2030-02-28').map((i) => i.date)).toEqual([
      '2030-01-31',
      '2030-02-28',
    ]);
    const received = receiveIncome(incomeSource(), KEY, rupees(48_000), TODAY, meta);
    expect(received).toMatchObject({ kind: 'income', source: 'salary', amount: rupees(48_000) });
    const next = expectedIncome({ ...data, transactions: [received] }, TODAY, '2030-02-28');
    expect(next.map((i) => i.date)).toEqual(['2030-02-28']);
  });
  it('never records repayments, refunds or returned deposits as income', () => {
    const kind = (patch: Parameters<typeof incomeSource>[0]) =>
      receiveIncome(incomeSource(patch), KEY, 100, TODAY, meta).kind;
    expect(kind({ type: 'friend_repayment' })).toBe('money_back');
    expect(kind({ type: 'refund' })).toBe('money_back');
    expect(kind({ type: 'refund', heldAccountId: 'deposit' })).toBe('transfer');
  });
});

describe('salary allocation', () => {
  const line = (
    id: string,
    bucket: AllocationLine['bucket'],
    amount: number,
    target: AllocationLine['target'] = { type: 'plan' },
  ): AllocationLine => ({ id, label: id, bucket, amount, target });
  const lines = [
    line('rent', 'essential', rupees(10_000), { type: 'bill', key: RENT }),
    line('living', 'essential', rupees(20_000)),
    line('card', 'debt', rupees(8000), { type: 'bill', key: 'stmt:jan' }),
    line('fund', 'savings', rupees(5000), { type: 'goal', goalId: 'emergency' }),
  ];
  const meta = { date: TODAY, createdAt: '' };
  const none = new Map<string, number>();

  it('leaves received minus essentials, debt and savings unallocated', () => {
    expect(planSummary(rupees(50_000), lines)).toEqual({
      received: rupees(50_000),
      essential: rupees(30_000),
      debt: rupees(8000),
      savings: rupees(5000),
      unallocated: rupees(7000),
    });
    expect(planSummary(rupees(1000), lines).unallocated).toBe(rupees(-42_000));
  });
  it('suggests only the bills this income has to cover', () => {
    const bills = currentBills(appData({ obligations: [obligation()] }), TODAY);
    expect(bills).toHaveLength(2);
    const linked = suggestLines(bills, [testGoal()], '2030-01-31').filter(
      (l) => l.target.type !== 'plan',
    );
    expect(linked.map((l) => l.id)).toEqual([RENT, 'goal:emergency']);
  });
  it('reserves for bills, earmarks for goals and leaves plan-only lines alone', () => {
    const effects = allocationEffects(null, { id: 'pay', lines }, [], none, meta);
    expect(effects.occurrences.map((o) => [o.id, o.reserved])).toEqual([
      [RENT, rupees(10_000)],
      ['stmt:jan', rupees(8000)],
    ]);
    expect(effects.earmarks).toHaveLength(1);
  });
  it('is safe to save twice, edit and undo', () => {
    const plan = { id: 'pay', lines };
    const first = allocationEffects(null, plan, [], none, meta);
    const again = allocationEffects(plan, plan, first.occurrences, none, meta);
    expect(again.occurrences).toEqual([]);
    expect(again.earmarks[0]!.id).toBe(first.earmarks[0]!.id);
    const undone = allocationEffects(plan, { id: 'pay', lines: [] }, first.occurrences, none, meta);
    expect(undone.occurrences.every((o) => o.reserved === 0)).toBe(true);
    expect(undone.removedEarmarkIds).toEqual([first.earmarks[0]!.id]);
  });
  it('adds on top of what a part-paid bill has already used', () => {
    const plan = {
      id: 'pay',
      lines: [line('rent', 'essential', rupees(3000), { type: 'bill', key: RENT })],
    };
    const effects = allocationEffects(null, plan, [], new Map([[RENT, rupees(4000)]]), meta);
    const data = appData({
      obligations: [obligation()],
      occurrences: effects.occurrences,
      transactions: [purchase('bank', rupees(4000), { link: RENT })],
    });
    expect(currentBills(data, TODAY)[0]!.reserved).toBe(rupees(3000));
  });
});

describe('savings goals', () => {
  const accounts = appData().accounts;
  const move = (fromAccountId: string, toAccountId: string, amount: number) =>
    tx({
      kind: 'transfer',
      fromAccountId,
      toAccountId,
      goalId: 'emergency',
      amount: rupees(amount),
    });
  it('counts transfers in, subtracts withdrawals, and spends nothing', () => {
    const progress = goalProgress(
      testGoal({ initialSaved: rupees(1000) }),
      [move('bank', 'savings', 60_000), move('savings', 'bank', 5000)],
      accounts,
      TODAY,
    );
    expect(progress).toMatchObject({
      saved: rupees(56_000),
      remaining: rupees(94_000),
      percent: 37,
      thisMonth: rupees(55_000),
      milestoneReached: true,
    });
  });
  it('counts money once when set-aside cash later moves to savings', () => {
    const earmark = (direction: 'add' | 'release') =>
      tx({ kind: 'earmark', goalId: 'emergency', direction, amount: rupees(3000) });
    const progress = goalProgress(
      testGoal(),
      [earmark('add'), earmark('release'), move('bank', 'savings', 3000)],
      accounts,
      TODAY,
    );
    expect(progress).toMatchObject({ saved: rupees(3000), earmarked: 0 });
  });
  it('handles missing targets and dates', () => {
    expect(goalProgress(testGoal({ target: null }), [], accounts, TODAY)).toMatchObject({
      percent: null,
      remaining: null,
      requiredMonthly: null,
    });
  });
  it('spreads the remainder over the months left', () => {
    const goal = testGoal({ target: rupees(1000), targetDate: '2030-03-10' });
    expect(goalProgress(goal, [], accounts, TODAY).requiredMonthly).toBe(33334);
  });
});
