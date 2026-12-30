import { z } from 'zod';
import { CATEGORY_IDS } from './categories';
import { isISODate, isMonthKey } from './dates';
import { MAX_AMOUNT } from './money';

/**
 * Single source of truth for stored data. TypeScript types are inferred from
 * these schemas, and imported backups are validated against the same ones.
 */
const id = z.string().min(1).max(120);
const text = z.string().trim().max(120);
const name = text.min(1);
const notes = z.string().max(1000);
const date = z.string().refine(isISODate, 'must be a real date (YYYY-MM-DD)');
const month = z.string().refine(isMonthKey, 'must be a month (YYYY-MM)');
const timestamp = z.string().min(1).max(40);
const positive = z.number().int('must be whole paise').positive().max(MAX_AMOUNT);
const nonNegative = z.number().int('must be whole paise').nonnegative().max(MAX_AMOUNT);
const dayOfMonth = z.number().int().min(1).max(31);
const category = z.enum(CATEGORY_IDS);

// ── Accounts ────────────────────────────────────────────────────────────────
const accountBase = { id, name, archived: z.boolean(), createdAt: timestamp };
export const cardAccountSchema = z.object({
  ...accountBase,
  kind: z.literal('card'),
  bank: text,
  network: z.enum(['visa', 'mastercard', 'rupay', 'amex', 'diners', 'other']),
  creditLimit: nonNegative,
  billingDay: dayOfMonth,
  dueDay: dayOfMonth,
  /** Basis points per month: 375 = 3.75%. */
  monthlyRateBps: z.number().int().min(0).max(2000),
  rateVerified: z.boolean(),
});
export const assetAccountSchema = z.object({
  ...accountBase,
  /** `held` is refundable money with someone else: deposits and loans to friends. */
  kind: z.enum(['bank', 'cash', 'savings', 'investment', 'held']),
});
export const accountSchema = z.discriminatedUnion('kind', [assetAccountSchema, cardAccountSchema]);

// ── Transactions ────────────────────────────────────────────────────────────
export const paymentMethodSchema = z.enum([
  'upi',
  'debit_card',
  'credit_card',
  'net_banking',
  'cash',
  'auto_debit',
]);
const transactionBase = {
  id,
  date,
  amount: positive,
  description: text,
  notes,
  /** Occurrence key of the bill, statement or expected income this settles. */
  link: id.nullable(),
  createdAt: timestamp,
};
export const transactionSchema = z.discriminatedUnion('kind', [
  z.object({
    ...transactionBase,
    kind: z.literal('expense'),
    accountId: id,
    categoryId: category,
    paymentMethod: paymentMethodSchema,
  }),
  z.object({
    ...transactionBase,
    kind: z.literal('refund'),
    accountId: id,
    categoryId: category,
  }),
  z.object({
    ...transactionBase,
    kind: z.literal('income'),
    accountId: id,
    source: z.enum(['salary', 'recurring', 'bonus', 'interest', 'other']),
  }),
  /** Cash coming back that was never income, e.g. a friend repaying you. */
  z.object({ ...transactionBase, kind: z.literal('money_back'), accountId: id }),
  z.object({
    ...transactionBase,
    kind: z.literal('transfer'),
    fromAccountId: id,
    toAccountId: id,
    goalId: id.nullable(),
  }),
  z.object({
    ...transactionBase,
    kind: z.literal('card_payment'),
    fromAccountId: id,
    cardId: id,
  }),
  z.object({
    ...transactionBase,
    kind: z.literal('card_charge'),
    cardId: id,
    chargeType: z.enum(['finance_charge', 'gst', 'fee']),
  }),
  /** Opening balances and reconciliations. Changes a balance; is neither income nor spending. */
  z.object({
    ...transactionBase,
    kind: z.literal('adjustment'),
    accountId: id,
    direction: z.enum(['increase', 'decrease']),
    reason: z.enum(['opening', 'reconcile']),
  }),
  /** Money that stays in the bank but is set aside for a goal. */
  z.object({
    ...transactionBase,
    kind: z.literal('earmark'),
    goalId: id,
    direction: z.enum(['add', 'release']),
  }),
]);

// ── Planning ────────────────────────────────────────────────────────────────
export const envelopeSchema = z.object({
  id,
  name,
  allocation: nonNegative,
  categoryIds: z.array(category),
  rollover: z.boolean(),
});
/** One budget per month; the month is the id. */
export const budgetSchema = z.object({ id: month, envelopes: z.array(envelopeSchema).max(50) });

export const frequencySchema = z.enum(['once', 'weekly', 'monthly', 'quarterly', 'yearly']);
const schedule = { frequency: frequencySchema, startDate: date, endDate: date.nullable() };

export const obligationSchema = z.object({
  id,
  name,
  kind: z.enum(['rent', 'bill', 'subscription', 'planned']),
  amount: positive,
  categoryId: category,
  ...schedule,
});

/** Per-occurrence state. Exists only once something about that occurrence differs. */
export const occurrenceSchema = z.object({
  id,
  reserved: nonNegative,
  /** Amount for this occurrence alone. Also freezes history when the bill later changes. */
  amount: positive.nullable(),
  /** Skipped or settled outside the app. */
  closed: z.boolean(),
});

export const incomeSourceSchema = z.object({
  id,
  name,
  type: z.enum(['salary', 'recurring', 'bonus', 'refund', 'friend_repayment']),
  amount: positive,
  accountId: id,
  /** Set when the money returns from a `held` account, making it a transfer. */
  heldAccountId: id.nullable(),
  ...schedule,
});

export const allocationTargetSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('bill'), key: id }),
  z.object({ type: z.literal('goal'), goalId: id }),
  z.object({ type: z.literal('plan') }),
]);
export const allocationLineSchema = z.object({
  id,
  label: name,
  bucket: z.enum(['essential', 'debt', 'savings']),
  amount: nonNegative,
  target: allocationTargetSchema,
});
/** Id equals the id of the income transaction being allocated. */
export const allocationPlanSchema = z.object({ id, lines: z.array(allocationLineSchema).max(100) });

export const goalSchema = z.object({
  id,
  name,
  template: z.enum(['emergency', 'marriage', 'parents', 'medical', 'investment', 'custom']),
  target: positive.nullable(),
  milestone: positive.nullable(),
  targetDate: date.nullable(),
  monthlyContribution: nonNegative,
  contributionDay: dayOfMonth.nullable(),
  /** Saved before the goal was created. Affects progress only, never balances. */
  initialSaved: nonNegative,
});

export const statementSchema = z.object({
  id,
  cardId: id,
  statementDate: date,
  dueDate: date,
  amount: nonNegative,
  minimumDue: nonNegative,
});

export const settingsSchema = z.object({
  id: z.literal('app'),
  onboarded: z.boolean(),
  protectedBuffer: nonNegative,
  theme: z.enum(['system', 'light', 'dark']),
  lastBackupAt: timestamp.nullable(),
  createdAt: timestamp,
});

export const appDataSchema = z.object({
  accounts: z.array(accountSchema),
  transactions: z.array(transactionSchema),
  budgets: z.array(budgetSchema),
  obligations: z.array(obligationSchema),
  occurrences: z.array(occurrenceSchema),
  incomeSources: z.array(incomeSourceSchema),
  allocationPlans: z.array(allocationPlanSchema),
  goals: z.array(goalSchema),
  statements: z.array(statementSchema),
  settings: z.array(settingsSchema).length(1),
});

export type AppData = z.infer<typeof appDataSchema>;
export type StoreName = keyof AppData;
export type EntityOf<S extends StoreName> = AppData[S][number];

export type Account = z.infer<typeof accountSchema>;
export type CardAccount = z.infer<typeof cardAccountSchema>;
export type AssetAccount = z.infer<typeof assetAccountSchema>;
export type Transaction = z.infer<typeof transactionSchema>;
export type TransactionKind = Transaction['kind'];
export type TransactionOf<K extends TransactionKind> = Extract<Transaction, { kind: K }>;
export type PaymentMethod = z.infer<typeof paymentMethodSchema>;
export type Envelope = z.infer<typeof envelopeSchema>;
export type Budget = z.infer<typeof budgetSchema>;
export type Frequency = z.infer<typeof frequencySchema>;
export type Obligation = z.infer<typeof obligationSchema>;
export type Occurrence = z.infer<typeof occurrenceSchema>;
export type IncomeSource = z.infer<typeof incomeSourceSchema>;
export type AllocationLine = z.infer<typeof allocationLineSchema>;
export type AllocationPlan = z.infer<typeof allocationPlanSchema>;
export type Goal = z.infer<typeof goalSchema>;
export type Statement = z.infer<typeof statementSchema>;
export type Settings = z.infer<typeof settingsSchema>;

export const STORE_NAMES = Object.keys(appDataSchema.shape) as StoreName[];
