import type { ChangeSet } from '@/data/db';
import { adjustmentFor } from '@/data/actions';
import { templateBudget } from '@/domain/budget';
import type { CategoryId } from '@/domain/categories';
import type { ISODate, MonthKey } from '@/domain/dates';
import type { Paise } from '@/domain/money';
import type { AssetAccount, CardAccount, Goal, Settings } from '@/domain/schema';
import { newId, nowISO } from '@/lib/id';
import { DEFAULT_RATE_BPS } from '../cards/presentation';

export interface OnboardingAnswers {
  bankName: string;
  balance: Paise;
  buffer: Paise;
  salary: { amount: Paise; date: ISODate } | null;
  rent: { amount: Paise; date: ISODate } | null;
  bills: { name: string; amount: Paise; date: ISODate; categoryId: CategoryId }[];
  cards: {
    name: string;
    bank: string;
    limit: Paise;
    billingDay: number;
    dueDay: number;
    outstanding: Paise;
  }[];
  budget: { month: MonthKey; total: Paise } | null;
  goals: Goal[];
}

/** Turns the answers into one change set, saved only when setup is finished. */
export function buildOnboarding(
  answers: OnboardingAnswers,
  settings: Settings,
  today: ISODate,
): ChangeSet {
  const createdAt = nowISO();
  const bank: AssetAccount = {
    id: newId(),
    name: answers.bankName.trim() || 'Bank account',
    kind: 'bank',
    archived: false,
    createdAt,
  };
  const cards = answers.cards.map((card) => ({
    account: {
      id: newId(),
      kind: 'card',
      name: card.name,
      bank: card.bank,
      network: 'other',
      creditLimit: card.limit,
      billingDay: card.billingDay,
      dueDay: card.dueDay,
      monthlyRateBps: DEFAULT_RATE_BPS,
      rateVerified: false,
      archived: false,
      createdAt,
    } satisfies CardAccount,
    outstanding: card.outstanding,
  }));
  const monthly = { frequency: 'monthly', endDate: null } as const;
  return {
    put: {
      accounts: [bank, ...cards.map((card) => card.account)],
      transactions: [
        adjustmentFor(bank.id, answers.balance, today, 'opening'),
        ...cards.map((c) => adjustmentFor(c.account.id, -c.outstanding, today, 'opening')),
      ].filter((tx) => tx !== null),
      incomeSources: answers.salary
        ? [
            {
              ...monthly,
              id: newId(),
              name: 'Salary',
              type: 'salary',
              amount: answers.salary.amount,
              startDate: answers.salary.date,
              accountId: bank.id,
              heldAccountId: null,
            },
          ]
        : [],
      obligations: [
        ...(answers.rent
          ? [
              {
                ...monthly,
                id: newId(),
                name: 'Rent',
                kind: 'rent' as const,
                amount: answers.rent.amount,
                categoryId: 'rent' as const,
                startDate: answers.rent.date,
              },
            ]
          : []),
        ...answers.bills.map((bill) => ({
          ...monthly,
          id: newId(),
          name: bill.name,
          kind: bill.categoryId === 'subscriptions' ? ('subscription' as const) : ('bill' as const),
          amount: bill.amount,
          categoryId: bill.categoryId,
          startDate: bill.date,
        })),
      ],
      budgets: answers.budget ? [templateBudget(answers.budget.month, answers.budget.total)] : [],
      goals: answers.goals,
      settings: [{ ...settings, onboarded: true, protectedBuffer: answers.buffer }],
    },
  };
}
