import { describe, expect, it } from 'vitest';
import { billsUntil } from '@/domain/bills';
import {
  cardSummary,
  dueDateFor,
  estimateInterest,
  lastBillingDate,
  statementStatus,
} from '@/domain/cards';
import { TODAY, appData, opening, purchase, rupees, statement, testCard, tx } from './fixtures';

const pay = (amount: number, patch: { date?: string; link?: string } = {}) =>
  tx({
    kind: 'card_payment',
    fromAccountId: 'bank',
    cardId: 'card',
    amount: rupees(amount),
    ...patch,
  });
const billed = purchase('card', rupees(8000), { date: '2030-01-02' });

describe('credit card partial payments', () => {
  it('tracks paid, remaining and minimum separately', () => {
    const status = statementStatus(statement(), [billed, pay(300)], TODAY);
    expect(status).toMatchObject({
      paid: rupees(300),
      remainingDue: rupees(7700),
      remainingMinimum: rupees(100),
      difference: 0,
    });
  });
  it('adds up several partial payments and never goes below zero', () => {
    const status = statementStatus(statement(), [billed, pay(5000), pay(4000)], TODAY);
    expect(status.remainingDue).toBe(0);
    expect(status.remainingMinimum).toBe(0);
  });
  it('ignores payments made before the statement', () => {
    expect(statementStatus(statement(), [pay(500, { date: '2030-01-04' })], TODAY).paid).toBe(0);
  });
  it('uses the link to settle a payment made on the statement date', () => {
    const date = '2030-01-05';
    expect(statementStatus(statement(), [billed, pay(500, { date })], TODAY).paid).toBe(0);
    const linked = statementStatus(
      statement(),
      [billed, pay(500, { date, link: 'stmt:jan' })],
      TODAY,
    );
    expect(linked.paid).toBe(rupees(500));
    expect(linked.difference).toBe(0);
  });
  it('lets later refunds reduce what is due without calling them payments', () => {
    const refund = tx({
      kind: 'refund',
      accountId: 'card',
      categoryId: 'shopping',
      amount: rupees(1000),
    });
    expect(statementStatus(statement(), [billed, refund], TODAY)).toMatchObject({
      paid: 0,
      refunds: rupees(1000),
      remainingDue: rupees(7000),
    });
  });
});

describe('card summary', () => {
  it('separates unbilled, statement and total outstanding', () => {
    const later = purchase('card', rupees(1500), { date: '2030-01-10' });
    const summary = cardSummary(testCard(), [billed, later, pay(3000)], [statement()], TODAY);
    expect(summary.outstanding).toBe(rupees(6500));
    expect(summary.unbilled).toBe(rupees(1500));
    expect(summary.latest?.remainingDue).toBe(rupees(5000));
    expect(summary.outstanding).toBe(summary.unbilled + summary.latest!.remainingDue);
    expect(summary.availableLimit).toBe(rupees(93_500));
  });
  describe('when a statement is older than the opening balance', () => {
    const summarise = (owed: number, extra: ReturnType<typeof tx>[] = []) =>
      cardSummary(
        testCard(),
        [opening('card', -rupees(owed), '2030-01-10'), ...extra],
        [statement()],
        TODAY,
      );
    it('treats the opening balance as already including it', () => {
      const summary = summarise(9000, [pay(3000)]);
      expect(summary.latest).toMatchObject({
        beforeTracking: true,
        difference: 0,
        remainingDue: rupees(5000),
      });
      expect(summary.outstanding).toBe(rupees(6000));
      expect(summary.unbilled).toBe(rupees(1000));
    });
    it('never shows more due than is owed in total', () => {
      const summary = summarise(500);
      expect(summary.latest?.remainingDue).toBe(rupees(500));
      expect(summary.unbilled).toBe(0);
    });
  });
  it('keeps cards independent', () => {
    const other = testCard('card2');
    expect(cardSummary(other, [billed, pay(100)], [statement()], TODAY)).toMatchObject({
      outstanding: 0,
      latest: null,
    });
  });
  it('shows an overpaid card as in credit', () => {
    expect(cardSummary(testCard(), [pay(100)], [], TODAY).outstanding).toBe(rupees(-100));
  });
  it('lists only the latest statement as a bill', () => {
    const data = appData({
      statements: [
        statement({ id: 'dec', statementDate: '2029-12-05', dueDate: '2029-12-25' }),
        statement(),
      ],
    });
    expect(billsUntil(data, TODAY, '2030-02-28').map((b) => b.key)).toEqual(['stmt:jan']);
  });
  it('works out billing and due dates across month ends', () => {
    expect(dueDateFor(testCard(), '2030-01-05')).toBe('2030-01-25');
    expect(dueDateFor(testCard('c', { billingDay: 20, dueDay: 8 }), '2030-12-20')).toBe(
      '2031-01-08',
    );
    expect(lastBillingDate(testCard('c', { billingDay: 31 }), '2030-03-01')).toBe('2030-02-28');
  });
});

describe('interest estimate', () => {
  it('charges the daily balance at the configured monthly rate', () => {
    // 10,000 for 30 days at 3.75% x 12 / 365 = 369.863… -> 369.86
    const buy = purchase('card', rupees(10_000), { date: '2030-01-01' });
    const estimate = estimateInterest([buy], 'card', 375, '2030-01-01', '2030-01-31');
    expect(estimate).toMatchObject({ interest: 36986, gst: 6657, total: 43643 });
  });
  it('uses real transaction dates, so paying earlier costs less', () => {
    const buy = purchase('card', rupees(10_000), { date: '2030-01-01' });
    const cost = (date: string) =>
      estimateInterest([buy, pay(5000, { date })], 'card', 375, '2030-01-01', '2030-01-31')
        .interest;
    expect(cost('2030-01-11')).toBeLessThan(cost('2030-01-21'));
    // 10 days x 10,000 + 20 days x 5,000
    expect(cost('2030-01-11')).toBe(24658);
  });
  it('is zero at a zero rate, in credit, or over an empty period', () => {
    expect(estimateInterest([billed], 'card', 0, '2030-01-01', '2030-02-01').total).toBe(0);
    expect(estimateInterest([pay(10)], 'card', 375, '2030-01-01', '2030-02-01').total).toBe(0);
    expect(estimateInterest([billed], 'card', 375, '2030-02-01', '2030-02-01').total).toBe(0);
  });
});
