import { describe, expect, it } from 'vitest';
import { applyChanges, emptyData } from '@/data/store';
import { createBackup, parseBackup } from '@/domain/backup';
import { buildOverview } from '@/domain/overview';
import { buildOnboarding, type OnboardingAnswers } from '@/features/onboarding/build';
import { TODAY, rupees, testGoal } from './fixtures';

const answers = (patch: Partial<OnboardingAnswers> = {}): OnboardingAnswers => ({
  bankName: '',
  balance: 0,
  buffer: 0,
  salary: null,
  rent: null,
  bills: [],
  cards: [],
  budget: null,
  goals: [],
  ...patch,
});
const build = (patch?: Partial<OnboardingAnswers>) => {
  const start = emptyData();
  return applyChanges(start, buildOnboarding(answers(patch), start.settings[0]!, TODAY));
};

describe('onboarding', () => {
  it('invents no figures when everything is skipped', () => {
    const data = build();
    expect(data.accounts).toHaveLength(1);
    expect(data.transactions).toEqual([]);
    expect(data.settings[0]!.onboarded).toBe(true);
  });
  it('creates valid data with salary expected rather than received', () => {
    const data = build({
      balance: rupees(40_000),
      buffer: rupees(5000),
      salary: { amount: rupees(60_000), date: '2030-01-31' },
      rent: { amount: rupees(12_000), date: '2030-02-01' },
      bills: [
        { name: 'Test Net', amount: rupees(700), date: '2030-01-18', categoryId: 'internet' },
      ],
      cards: [
        { name: 'Test', bank: '', limit: 0, billingDay: 5, dueDay: 25, outstanding: rupees(3000) },
      ],
      budget: { month: '2030-01', total: rupees(20_000) },
      goals: [testGoal()],
    });
    expect(parseBackup(JSON.stringify(createBackup(data, 'now'))).ok).toBe(true);
    const overview = buildOverview(data, TODAY);
    expect(overview.available).toBe(rupees(40_000));
    expect(overview.safe).toBe(rupees(35_000));
    expect(overview.cardOutstanding).toBe(rupees(3000));
    expect(overview.income?.amount).toBe(rupees(60_000));
    expect(overview.budget?.allocated).toBe(rupees(20_000));
  });
});
