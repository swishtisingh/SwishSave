import { describe, expect, it } from 'vitest';
import { availableCash, balancesAsOf, newestFirst, postings, spendingOf } from '@/domain/ledger';
import { sum, sumBy } from '@/domain/money';
import { monthReport } from '@/domain/reports';
import { TODAY, account, appData, opening, purchase, rupees, tx } from './fixtures';

const MONTH = '2030-01';
const transfer = (fromAccountId: string, toAccountId: string, amount: number) =>
  tx({ kind: 'transfer', fromAccountId, toAccountId, amount, goalId: null });

describe('transfers between accounts', () => {
  it('posts two legs that sum to zero', () => {
    expect(sum(postings(transfer('bank', 'savings', 500)).map((p) => p.delta))).toBe(0);
  });
  it('is neither income nor spending', () => {
    const data = appData({
      transactions: [opening('bank', rupees(1000)), transfer('bank', 'savings', rupees(400))],
    });
    const report = monthReport(data, MONTH, TODAY);
    expect(report).toMatchObject({
      income: 0,
      expenses: 0,
      savings: rupees(400),
      netCashFlow: rupees(-400),
      closingBalance: rupees(600),
    });
  });
  it('nets out entirely between two spendable accounts', () => {
    const base = appData();
    const data = appData({
      accounts: [...base.accounts, account('wallet', 'cash')],
      transactions: [transfer('bank', 'wallet', rupees(100))],
    });
    expect(monthReport(data, MONTH, TODAY)).toMatchObject({ netCashFlow: 0, closingBalance: 0 });
  });
  it('treats a security deposit as money held elsewhere, not spending', () => {
    const deposit = transfer('bank', 'deposit', rupees(20_000));
    expect(spendingOf(deposit)).toBeNull();
    expect(balancesAsOf([deposit], TODAY).get('deposit')).toBe(rupees(20_000));
  });
});

describe('credit card repayment accounting', () => {
  const buy = purchase('card', rupees(3000));
  const repay = tx({
    kind: 'card_payment',
    fromAccountId: 'bank',
    cardId: 'card',
    amount: rupees(3000),
  });

  it('reduces the liability and the bank together without new spending', () => {
    const balances = balancesAsOf([opening('bank', rupees(10_000)), buy, repay], TODAY);
    expect(balances.get('bank')).toBe(rupees(7000));
    expect(balances.get('card')).toBe(0);
    expect(spendingOf(repay)).toBeNull();
  });
  it('counts a purchase once, when it is made', () => {
    const report = monthReport(appData({ transactions: [buy, repay] }), MONTH, TODAY);
    expect(report.expenses).toBe(rupees(3000));
    expect(report.cardRepayments).toBe(rupees(3000));
    expect(report.netCashFlow).toBe(rupees(-3000));
  });
  it('counts posted finance charges and GST as spending', () => {
    const charges = [
      tx({ kind: 'card_charge', cardId: 'card', chargeType: 'finance_charge', amount: 10000 }),
      tx({ kind: 'card_charge', cardId: 'card', chargeType: 'gst', amount: 1800 }),
    ];
    const report = monthReport(appData({ transactions: charges }), MONTH, TODAY);
    expect(report.byCategory).toEqual([{ categoryId: 'card_charges', amount: 11800 }]);
    expect(report.netCashFlow).toBe(0);
  });
});

describe('refund handling', () => {
  const refund = tx({
    kind: 'refund',
    accountId: 'card',
    categoryId: 'groceries',
    amount: rupees(200),
  });
  it('reduces category spending and is never income', () => {
    const data = appData({ transactions: [purchase('card', rupees(500)), refund] });
    const report = monthReport(data, MONTH, TODAY);
    expect(report.expenses).toBe(rupees(300));
    expect(report.income).toBe(0);
    expect(balancesAsOf(data.transactions, TODAY).get('card')).toBe(rupees(-300));
  });
  it('allows a month of net refunds to go negative', () => {
    expect(monthReport(appData({ transactions: [refund] }), MONTH, TODAY).expenses).toBe(
      rupees(-200),
    );
  });
});

describe('display order', () => {
  it('is the same whatever order entries are loaded in', () => {
    const entries = ['a', 'b', 'c'].map((id) => purchase('bank', 1, { id }));
    const ids = (list: typeof entries) => [...list].sort(newestFirst).map((entry) => entry.id);
    expect(ids(entries)).toEqual(ids([...entries].reverse()));
  });
});

describe('balances', () => {
  it('goes negative instead of hiding an overdraft', () => {
    const data = appData({ transactions: [opening('bank', 100), purchase('bank', 250)] });
    expect(availableCash(data.accounts, balancesAsOf(data.transactions, TODAY))).toBe(-150);
  });
  it('excludes savings, deposits and cards from available cash', () => {
    const data = appData({
      transactions: ['bank', 'savings', 'invest', 'deposit', 'card'].map((id) => opening(id, 100)),
    });
    expect(availableCash(data.accounts, balancesAsOf(data.transactions, TODAY))).toBe(100);
  });
  it('ignores transactions dated after today', () => {
    expect(balancesAsOf([purchase('bank', 100, { date: '2030-02-01' })], TODAY).size).toBe(0);
  });
  it('stays exact over thousands of small entries', () => {
    const many = Array.from({ length: 10_000 }, () => purchase('bank', 10));
    expect(balancesAsOf(many, TODAY).get('bank')).toBe(-100_000);
  });
  it('keeps opening balances and reconciliations out of income and cash flow', () => {
    const report = monthReport(appData({ transactions: [opening('bank', 5000)] }), MONTH, TODAY);
    expect(report).toMatchObject({
      income: 0,
      netCashFlow: 0,
      adjustments: 5000,
      closingBalance: 5000,
    });
  });
  it('explains the closing balance as opening + cash flow + adjustments', () => {
    const data = appData({
      transactions: [
        opening('bank', rupees(9000), '2029-12-01'),
        tx({ kind: 'income', source: 'salary', accountId: 'bank', amount: rupees(100) }),
        tx({ kind: 'money_back', accountId: 'bank', amount: rupees(50) }),
        purchase('bank', rupees(30)),
        purchase('card', rupees(70)),
        transfer('bank', 'savings', rupees(20)),
      ],
    });
    const before = monthReport(data, '2029-12', TODAY).closingBalance;
    const now = monthReport(data, MONTH, TODAY);
    expect(before + now.netCashFlow + now.adjustments).toBe(now.closingBalance);
    expect(now.income).toBe(rupees(100));
    expect(sumBy(now.byCategory, (c) => c.amount)).toBe(now.expenses);
  });
});
