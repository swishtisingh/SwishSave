import type {
  AppData,
  AssetAccount,
  CardAccount,
  Goal,
  IncomeSource,
  Obligation,
  Statement,
  Transaction,
} from '@/domain/schema';
import { emptyData } from '@/data/store';

/** Clearly fictional data, used only by automated tests. */
export const TODAY = '2030-01-15';
const createdAt = '2030-01-01T00:00:00.000Z';
let counter = 0;
const nextId = () => `test-${++counter}`;

export const rupees = (amount: number) => Math.round(amount * 100);

export const account = (id: string, kind: AssetAccount['kind']): AssetAccount => ({
  id,
  name: `Test ${id}`,
  kind,
  archived: false,
  createdAt,
});

export const testCard = (id = 'card', patch: Partial<CardAccount> = {}): CardAccount => ({
  id,
  name: 'Test Card',
  kind: 'card',
  bank: 'Fictional Bank',
  network: 'visa',
  creditLimit: rupees(100_000),
  billingDay: 5,
  dueDay: 25,
  monthlyRateBps: 375,
  rateVerified: false,
  archived: false,
  createdAt,
  ...patch,
});

type Body<T> = T extends unknown
  ? Omit<T, 'id' | 'date' | 'description' | 'notes' | 'link' | 'createdAt'> &
      Partial<Pick<Transaction, 'id' | 'date' | 'description' | 'notes' | 'link'>>
  : never;

export const tx = (body: Body<Transaction>): Transaction =>
  ({
    id: nextId(),
    date: TODAY,
    description: 'Test entry',
    notes: '',
    link: null,
    createdAt,
    ...body,
  }) as Transaction;

export const opening = (accountId: string, amount: number, date = '2030-01-01') =>
  tx({
    kind: 'adjustment',
    accountId,
    amount: Math.abs(amount),
    direction: amount >= 0 ? 'increase' : 'decrease',
    reason: 'opening',
    date,
  });

export const purchase = (
  accountId: string,
  amount: number,
  patch: Partial<Extract<Transaction, { kind: 'expense' }>> = {},
) =>
  tx({
    kind: 'expense',
    accountId,
    amount,
    categoryId: 'groceries',
    paymentMethod: accountId.startsWith('card') ? 'credit_card' : 'upi',
    ...patch,
  });

export const obligation = (patch: Partial<Obligation> = {}): Obligation => ({
  id: 'rent',
  name: 'Test Rent',
  kind: 'rent',
  amount: rupees(10_000),
  categoryId: 'rent',
  frequency: 'monthly',
  startDate: '2030-01-20',
  endDate: null,
  ...patch,
});

export const incomeSource = (patch: Partial<IncomeSource> = {}): IncomeSource => ({
  id: 'job',
  name: 'Test Salary',
  type: 'salary',
  amount: rupees(50_000),
  accountId: 'bank',
  heldAccountId: null,
  frequency: 'monthly',
  startDate: '2030-01-31',
  endDate: null,
  ...patch,
});

export const testGoal = (patch: Partial<Goal> = {}): Goal => ({
  id: 'emergency',
  name: 'Test Emergency',
  template: 'emergency',
  target: rupees(150_000),
  milestone: rupees(50_000),
  targetDate: null,
  monthlyContribution: rupees(5_000),
  contributionDay: null,
  initialSaved: 0,
  ...patch,
});

export const statement = (patch: Partial<Statement> = {}): Statement => ({
  id: 'jan',
  cardId: 'card',
  statementDate: '2030-01-05',
  dueDate: '2030-01-25',
  amount: rupees(8_000),
  minimumDue: rupees(400),
  ...patch,
});

export const appData = (patch: Partial<AppData> = {}): AppData => ({
  ...emptyData(),
  accounts: [
    account('bank', 'bank'),
    account('savings', 'savings'),
    account('invest', 'investment'),
    account('deposit', 'held'),
    testCard(),
  ],
  ...patch,
});
