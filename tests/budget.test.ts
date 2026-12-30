import { describe, expect, it } from 'vitest';
import {
  budgetLevel,
  budgetSummary,
  daysLeftIn,
  reallocate,
  templateBudget,
} from '@/domain/budget';
import { sumBy } from '@/domain/money';
import { TODAY, purchase, rupees, tx } from './fixtures';

const MONTH = '2030-01';
const total = (budget: ReturnType<typeof templateBudget>) =>
  sumBy(budget.envelopes, (e) => e.allocation);

describe('budget remaining', () => {
  it('starts from a 20,000 template', () => {
    const budget = templateBudget(MONTH);
    expect(budget.envelopes.map((e) => e.allocation / 100)).toEqual([9000, 3000, 1500, 3000, 3500]);
    expect(total(budget)).toBe(rupees(20_000));
  });
  it('scales the template to any total exactly', () => {
    for (const amount of [rupees(33_333), 1, 0, 1234567]) {
      expect(total(templateBudget(MONTH, amount))).toBe(amount);
    }
  });
  it('subtracts spending, adds back refunds and ignores non-spending', () => {
    const summary = budgetSummary(
      [templateBudget(MONTH)],
      [
        purchase('bank', rupees(1000)),
        purchase('card', rupees(500)),
        tx({ kind: 'refund', accountId: 'card', categoryId: 'groceries', amount: rupees(200) }),
        tx({ kind: 'card_payment', fromAccountId: 'bank', cardId: 'card', amount: rupees(500) }),
        purchase('bank', rupees(12_000), { categoryId: 'rent' }),
        purchase('bank', rupees(999), { date: '2029-12-31' }),
      ],
      MONTH,
      TODAY,
    )!;
    expect(summary.spent).toBe(rupees(1300));
    expect(summary.remaining).toBe(rupees(18_700));
    expect(summary.outside).toBe(rupees(12_000));
    expect(summary.daysLeft).toBe(17);
    expect(summary.dailyAllowance).toBe(rupees(1100));
  });
  it('warns at exactly 75% and 90%, and once exceeded', () => {
    expect(budgetLevel(7499, 10_000)).toBe('ok');
    expect(budgetLevel(7500, 10_000)).toBe('watch');
    expect(budgetLevel(9000, 10_000)).toBe('near');
    expect(budgetLevel(10_000, 10_000)).toBe('near');
    expect(budgetLevel(10_001, 10_000)).toBe('over');
    expect(budgetLevel(0, 0)).toBe('ok');
    expect(budgetLevel(1, 0)).toBe('over');
  });
  it('gives no allowance once overspent or finished', () => {
    const over = budgetSummary(
      [templateBudget(MONTH, 100)],
      [purchase('bank', 500)],
      MONTH,
      TODAY,
    )!;
    expect(over).toMatchObject({ remaining: -400, dailyAllowance: 0 });
    expect(daysLeftIn('2029-12', TODAY)).toBe(0);
    expect(daysLeftIn('2030-02', TODAY)).toBe(28);
    expect(daysLeftIn(MONTH, '2030-01-31')).toBe(1);
  });
  it('returns null for a month without a budget', () => {
    expect(budgetSummary([], [], MONTH, TODAY)).toBeNull();
  });
});

describe('rollover', () => {
  const december = templateBudget('2029-12');
  december.envelopes = december.envelopes.map((e) => ({ ...e, rollover: e.id === 'food' }));
  const food = (spent: number) =>
    budgetSummary(
      [december, templateBudget(MONTH)],
      [purchase('bank', spent, { date: '2029-12-10' })],
      MONTH,
      TODAY,
    )!.envelopes;
  it('carries unspent money only where enabled', () => {
    const [groceries, travel] = food(rupees(8000));
    expect(groceries).toMatchObject({ carriedIn: rupees(1000), available: rupees(10_000) });
    expect(travel!.carriedIn).toBe(0);
  });
  it('does not carry overspending', () => {
    expect(food(rupees(9500))[0]!.carriedIn).toBe(0);
  });
});

describe('reallocation', () => {
  it('moves money without changing the total', () => {
    const moved = reallocate(templateBudget(MONTH), 'food', 'travel', rupees(500));
    expect(total(moved)).toBe(rupees(20_000));
    expect(moved.envelopes[0]!.allocation).toBe(rupees(8500));
    expect(moved.envelopes[1]!.allocation).toBe(rupees(3500));
  });
  it('refuses invalid moves', () => {
    const budget = templateBudget(MONTH);
    expect(() => reallocate(budget, 'food', 'travel', rupees(9001))).toThrow();
    expect(() => reallocate(budget, 'food', 'food', 1)).toThrow();
    expect(() => reallocate(budget, 'food', 'travel', 0)).toThrow();
  });
});
