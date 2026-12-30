import { isOpen, type Bill } from './bills';
import { addDays, type ISODate } from './dates';
import { sumBy, type Paise } from './money';
import { incomeKey, occurrencesBetween } from './recurrence';
import type {
  AllocationLine,
  AllocationPlan,
  AppData,
  Goal,
  IncomeSource,
  Occurrence,
  Transaction,
} from './schema';

export interface ExpectedIncome {
  key: string;
  source: IncomeSource;
  date: ISODate;
  amount: Paise;
  overdue: boolean;
}

/** Income not yet received. This is never added to available cash. */
export function expectedIncome(data: AppData, today: ISODate, until: ISODate): ExpectedIncome[] {
  const received = new Set(data.transactions.map((tx) => tx.link));
  const closed = new Set(data.occurrences.filter((o) => o.closed).map((o) => o.id));
  return data.incomeSources
    .flatMap((source) =>
      occurrencesBetween(source, source.startDate, until).map((date) => ({
        key: incomeKey(source.id, date),
        source,
        date,
        amount: source.amount,
        overdue: date < today,
      })),
    )
    .filter((item) => !received.has(item.key) && !closed.has(item.key))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function nextIncome(data: AppData, today: ISODate): ExpectedIncome | null {
  const upcoming = expectedIncome(data, today, addDays(today, 370));
  return upcoming.find((i) => i.source.type === 'salary') ?? upcoming[0] ?? null;
}

/**
 * How far current cash has to stretch: to the next income, or 30 days when none
 * is known, it is late, or it is far away.
 */
export function coverUntil(income: ExpectedIncome | null, today: ISODate): ISODate {
  return income && income.date > today && income.date <= addDays(today, 45)
    ? income.date
    : addDays(today, 30);
}

/** The ledger entry for money that has arrived. Only true earnings become `income`. */
export function receiveIncome(
  source: IncomeSource,
  key: string,
  amount: Paise,
  date: ISODate,
  meta: { id: string; createdAt: string },
): Transaction {
  const base = { ...meta, date, amount, description: source.name, notes: '', link: key };
  if (source.heldAccountId) {
    return {
      ...base,
      kind: 'transfer',
      fromAccountId: source.heldAccountId,
      toAccountId: source.accountId,
      goalId: null,
    };
  }
  switch (source.type) {
    case 'salary':
    case 'recurring':
    case 'bonus':
      return { ...base, kind: 'income', accountId: source.accountId, source: source.type };
    case 'refund':
    case 'friend_repayment':
      return { ...base, kind: 'money_back', accountId: source.accountId };
  }
}

export interface PlanSummary {
  received: Paise;
  essential: Paise;
  debt: Paise;
  savings: Paise;
  unallocated: Paise;
}

export function planSummary(received: Paise, lines: AllocationLine[]): PlanSummary {
  const total = (bucket: AllocationLine['bucket']) =>
    sumBy(
      lines.filter((line) => line.bucket === bucket),
      (line) => line.amount,
    );
  const essential = total('essential');
  const debt = total('debt');
  const savings = total('savings');
  return { received, essential, debt, savings, unallocated: received - essential - debt - savings };
}

const planLine = (
  id: string,
  label: string,
  bucket: AllocationLine['bucket'],
  target: AllocationLine['target'] = { type: 'plan' },
): AllocationLine => ({ id, label, bucket, amount: 0, target });

/**
 * A starting plan: real bills and goals become linked lines, the rest are
 * plan-only. Only bills this income must cover are listed, so one salary is not
 * asked to pay two months of rent.
 */
export function suggestLines(bills: Bill[], goals: Goal[], until: ISODate): AllocationLine[] {
  const open = bills.filter(
    (bill) => isOpen(bill) && (bill.source === 'statement' || bill.dueDate <= until),
  );
  const billLine = (bill: Bill) =>
    planLine(bill.key, bill.name, bill.source === 'statement' ? 'debt' : 'essential', {
      type: 'bill',
      key: bill.key,
    });
  const obligations = open.filter((b) => b.source === 'obligation').map(billLine);
  const cards = open.filter((b) => b.source === 'statement').map(billLine);
  const hasRent = open.some((bill) => bill.kind === 'rent');

  const templates: [Goal['template'], string][] = [
    ['emergency', 'Emergency savings'],
    ['medical', 'Medical savings'],
    ['investment', 'Investments'],
    ['marriage', 'Marriage savings'],
    ['parents', "Parents' gift fund"],
  ];
  return [
    ...(hasRent ? [] : [planLine('rent', 'Rent', 'essential')]),
    ...obligations,
    planLine('furniture', 'Furniture', 'essential'),
    planLine('living', 'Living expenses', 'essential'),
    ...(cards.length ? cards : [planLine('cards', 'Credit card repayments', 'debt')]),
    ...goals.map((goal) =>
      planLine(`goal:${goal.id}`, goal.name, 'savings', { type: 'goal', goalId: goal.id }),
    ),
    ...templates
      .filter(([template]) => !goals.some((goal) => goal.template === template))
      .map(([template, label]) => planLine(template, label, 'savings')),
  ];
}

export interface AllocationEffects {
  occurrences: Occurrence[];
  earmarks: Transaction[];
  removedEarmarkIds: string[];
}

/**
 * Turns a plan into real reservations. Only the difference from the previously
 * saved version is applied, so saving twice never reserves twice, and passing
 * no lines undoes the plan.
 */
export function allocationEffects(
  previous: AllocationPlan | null,
  next: AllocationPlan,
  occurrences: Occurrence[],
  /** Already paid per bill key. Payments use up reservations, so new money goes on top. */
  paid: ReadonlyMap<string, Paise>,
  meta: { date: ISODate; createdAt: string },
): AllocationEffects {
  const change = new Map<string, Paise>();
  const track = (lines: AllocationLine[], sign: 1 | -1) => {
    for (const { target, amount } of lines) {
      if (target.type === 'bill') {
        change.set(target.key, (change.get(target.key) ?? 0) + sign * amount);
      }
    }
  };
  track(previous?.lines ?? [], -1);
  track(next.lines, 1);

  const existing = new Map(occurrences.map((o) => [o.id, o]));
  const updated = [...change]
    .filter(([, delta]) => delta !== 0)
    .map(([key, delta]): Occurrence => {
      const current = existing.get(key) ?? { id: key, reserved: 0, amount: null, closed: false };
      const base = delta > 0 ? Math.max(current.reserved, paid.get(key) ?? 0) : current.reserved;
      return { ...current, reserved: Math.max(0, base + delta) };
    });

  const earmarkId = (line: AllocationLine) => `alloc:${next.id}:${line.id}`;
  const earmarks = next.lines.flatMap((line): Transaction[] =>
    line.target.type === 'goal' && line.amount > 0
      ? [
          {
            id: earmarkId(line),
            kind: 'earmark',
            goalId: line.target.goalId,
            direction: 'add',
            amount: line.amount,
            date: meta.date,
            description: `Set aside for ${line.label}`.slice(0, 120),
            notes: '',
            link: null,
            createdAt: meta.createdAt,
          },
        ]
      : [],
  );
  const kept = new Set(earmarks.map((tx) => tx.id));
  const removedEarmarkIds = (previous?.lines ?? [])
    .filter((line) => line.target.type === 'goal' && line.amount > 0)
    .map(earmarkId)
    .filter((id) => !kept.has(id));
  return { occurrences: updated, earmarks, removedEarmarkIds };
}
