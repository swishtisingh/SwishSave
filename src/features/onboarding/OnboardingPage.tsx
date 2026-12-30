import { ChevronLeft, ShieldCheck, Sprout, Trash2 } from 'lucide-react';
import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useApp } from '@/app/context';
import { requestPersistence } from '@/data/persist';
import { parseBackup } from '@/domain/backup';
import { daysLeftIn, templateBudget, TEMPLATE_TOTAL } from '@/domain/budget';
import { CATEGORIES, categoryName, type CategoryId } from '@/domain/categories';
import { addMonthsToKey, formatDay, formatMonth, monthOf } from '@/domain/dates';
import { formatINR, parseRupees, toAmountInput } from '@/domain/money';
import { newId } from '@/lib/id';
import { Button, IconButton } from '@/ui/Button';
import {
  DateField,
  FormError,
  MoneyField,
  requireAmount,
  requireDate,
  requireDay,
  requireText,
  Segmented,
  SelectField,
  TextField,
} from '@/ui/form';
import { cx } from '@/ui/cx';
import { Card } from '@/ui/layout';
import { GOAL_TEMPLATES } from '../goals/templates';
import { buildOnboarding, type OnboardingAnswers } from './build';

const STEPS = [
  'welcome',
  'balance',
  'salary',
  'rent',
  'bills',
  'cards',
  'budget',
  'goals',
] as const;
type Step = (typeof STEPS)[number];

const TITLES: Record<Step, [title: string, subtitle: string]> = {
  welcome: ['Save it, until you make it', ''],
  balance: ["What's in your bank today?", 'Check your banking app for the exact figure.'],
  salary: ['When are you paid?', "We'll show it as expected, never as money you already have."],
  rent: ['Do you pay rent?', "We'll help you set it aside before it's due."],
  bills: ['Any regular bills?', 'Electricity, internet, subscriptions. Add as many as you like.'],
  cards: ['Do you use credit cards?', 'A nickname is enough. Never enter a card number.'],
  budget: ['How much for monthly living?', 'Everyday spending only, without rent or savings.'],
  goals: ['What are you saving for?', 'Pick any that fit. You can add details later.'],
};

/** An added bill or card, with a way to remove it. */
function Added({
  title,
  detail,
  onRemove,
}: {
  title: string;
  detail: string;
  onRemove: () => void;
}) {
  return (
    <div className="flex items-center justify-between rounded-2xl bg-sage-soft py-1 pr-1 pl-4">
      <span>
        <span className="block font-medium">{title}</span>
        <span className="text-xs text-muted">{detail}</span>
      </span>
      <IconButton label={`Remove ${title}`} onClick={onRemove}>
        <Trash2 size={18} />
      </IconButton>
    </div>
  );
}

const without = <T,>(items: T[], index: number) => items.filter((_, i) => i !== index);

export default function OnboardingPage() {
  const { settings, today, actions } = useApp();
  const [index, setIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const step = STEPS[index]!;

  const [bank, setBank] = useState({ name: '', balance: '', buffer: '' });
  const [salary, setSalary] = useState({ amount: '', date: '' });
  const [rent, setRent] = useState({ amount: '', date: '' });
  const [bills, setBills] = useState<OnboardingAnswers['bills']>([]);
  const emptyBill = { name: '', amount: '', date: '', categoryId: 'electricity' as CategoryId };
  const [bill, setBill] = useState(emptyBill);
  const [cards, setCards] = useState<OnboardingAnswers['cards']>([]);
  const emptyCard = { name: '', bank: '', limit: '', billingDay: '', dueDay: '', outstanding: '' };
  const [card, setCard] = useState(emptyCard);
  const [budgetTotal, setBudgetTotal] = useState(toAmountInput(TEMPLATE_TOTAL));
  const thisMonth = monthOf(today);
  const nextMonth = addMonthsToKey(thisMonth, 1);
  // Late in the month, a full monthly budget only makes sense from the next one.
  const [budgetMonth, setBudgetMonth] = useState(
    daysLeftIn(thisMonth, today) <= 7 ? nextMonth : thisMonth,
  );
  const [picked, setPicked] = useState<string[]>([]);
  const [targets, setTargets] = useState<Record<string, string>>({});
  const [skipped, setSkipped] = useState<Step[]>([]);

  const zeroOk = { allowZero: true };
  const optional = (value: string, label: string) =>
    value.trim() ? requireAmount(value, label, zeroOk) : 0;

  const readBill = () => ({
    name: requireText(bill.name, "the bill's name"),
    amount: requireAmount(bill.amount),
    date: requireDate(bill.date, 'the next due date'),
    categoryId: bill.categoryId,
  });
  const readCard = () => ({
    name: requireText(card.name, 'a card name'),
    bank: card.bank.trim(),
    limit: optional(card.limit, 'a credit limit'),
    billingDay: requireDay(card.billingDay, 'Billing day'),
    dueDay: requireDay(card.dueDay, 'Payment due day'),
    outstanding: optional(card.outstanding, 'the outstanding amount'),
  });
  const billStarted = Boolean(bill.name || bill.amount || bill.date);
  const cardStarted = Boolean(card.name || card.billingDay || card.dueDay || card.outstanding);

  /** Runs a step action, showing validation messages in place. */
  const attempt = (action: () => void) => {
    try {
      setError(null);
      action();
    } catch (cause) {
      if (!(cause instanceof FormError)) throw cause;
      setError(cause.message);
    }
  };

  const goals = (): OnboardingAnswers['goals'] =>
    GOAL_TEMPLATES.filter((t) => picked.includes(t.template)).map((t) => {
      const amount = optional(targets[t.template] ?? '', `an amount for ${t.name}`);
      const byMonth = t.template === 'parents' || t.template === 'investment';
      return {
        id: newId(),
        name: t.name,
        template: t.template,
        target: byMonth ? null : amount || t.target,
        milestone:
          !byMonth && t.milestone && (amount || t.target!) >= t.milestone ? t.milestone : null,
        targetDate: null,
        monthlyContribution: byMonth ? amount || t.monthlyContribution : 0,
        contributionDay: null,
        initialSaved: 0,
      };
    });

  const finish = async (omit: Step[]) => {
    const has = (name: Step) => !omit.includes(name);
    const answers: OnboardingAnswers = {
      bankName: bank.name,
      balance: has('balance')
        ? requireAmount(bank.balance || '0', 'your balance', {
            allowZero: true,
            allowNegative: true,
          })
        : 0,
      buffer: has('balance') ? optional(bank.buffer, 'a buffer') : 0,
      salary:
        has('salary') && salary.amount
          ? { amount: requireAmount(salary.amount), date: requireDate(salary.date) }
          : null,
      rent:
        has('rent') && rent.amount
          ? { amount: requireAmount(rent.amount), date: requireDate(rent.date) }
          : null,
      bills: has('bills') ? bills : [],
      cards: has('cards') ? cards : [],
      budget: has('budget')
        ? { month: budgetMonth, total: requireAmount(budgetTotal, 'a budget') }
        : null,
      goals: has('goals') ? goals() : [],
    };
    await actions.commit(buildOnboarding(answers, settings, today));
    requestPersistence();
  };
  const finishSafely = (omit: Step[]) =>
    finish(omit).catch((cause: unknown) =>
      setError(
        cause instanceof FormError ? cause.message : 'Could not save on this device. Try again.',
      ),
    );

  const next = (omit: Step[]) => {
    if (index === STEPS.length - 1) void finishSafely(omit);
    else setIndex(index + 1);
    scrollTo(0, 0);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    attempt(() => {
      if (step === 'balance') {
        requireAmount(bank.balance, 'your balance', { allowZero: true, allowNegative: true });
        optional(bank.buffer, 'a buffer');
      }
      if (step === 'salary') {
        requireAmount(salary.amount, 'your salary');
        requireDate(salary.date, 'your next salary date');
      }
      if (step === 'rent') {
        requireAmount(rent.amount, 'your rent');
        requireDate(rent.date, 'the next due date');
      }
      if (step === 'bills' && billStarted) {
        const added = readBill();
        setBills((all) => [...all, added]);
        setBill(emptyBill);
      }
      if (step === 'cards' && cardStarted) {
        const added = readCard();
        setCards((all) => [...all, added]);
        setCard(emptyCard);
      }
      if (step === 'budget') requireAmount(budgetTotal, 'a budget');
      if (step === 'goals') {
        const missing = goals().find((g) => g.target === null && g.monthlyContribution === 0);
        if (missing) throw new FormError(`Enter an amount for ${missing.name}.`);
      }
      const omit = skipped.filter((s) => s !== step);
      setSkipped(omit);
      next(omit);
    });
  };

  const skip = () => {
    setError(null);
    const omit = [...skipped.filter((s) => s !== step), step];
    setSkipped(omit);
    next(omit);
  };

  const restore = async (file: File) => {
    const result = parseBackup(await file.text());
    if (!result.ok) return setError(`This file can't be restored. ${result.errors[0]}`);
    try {
      await actions.replaceAll(result.backup.data);
      requestPersistence();
    } catch {
      setError('The backup could not be saved on this device.');
    }
  };

  const preview = templateBudget(budgetMonth, Math.max(0, parseRupees(budgetTotal) ?? 0));

  const content: Record<Step, ReactNode> = {
    welcome: (
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <span className="hero mb-8 grid size-28 place-items-center rounded-[2rem] shadow-xl">
          <Sprout size={56} strokeWidth={1.5} aria-hidden />
        </span>
        <p className="mb-1 font-semibold text-primary">SwishSave</p>
        <h1 className="text-4xl leading-tight font-bold tracking-tight text-balance">
          Save it, until you make it
        </h1>
        <p className="mt-4 max-w-sm text-muted">
          See where your money goes, what's spoken for, and what's truly safe to spend.
        </p>
        <p className="mt-8 flex max-w-sm items-start gap-3 rounded-card bg-surface p-4 text-left text-sm shadow-card">
          <ShieldCheck className="shrink-0 text-primary" aria-hidden />
          Your figures stay on this device. No sign-up, no bank connection, no tracking.
        </p>
      </div>
    ),
    balance: (
      <>
        <MoneyField
          label="Current bank balance"
          value={bank.balance}
          onChange={(balance) => setBank({ ...bank, balance })}
        />
        <TextField
          label="Account name (optional)"
          placeholder="Salary account"
          value={bank.name}
          onChange={(name) => setBank({ ...bank, name })}
        />
        <MoneyField
          label="Protected buffer (optional)"
          value={bank.buffer}
          onChange={(buffer) => setBank({ ...bank, buffer })}
          hint="A cushion that's never counted as safe to spend."
        />
      </>
    ),
    salary: (
      <>
        <MoneyField
          label="Monthly take-home salary"
          value={salary.amount}
          onChange={(amount) => setSalary({ ...salary, amount })}
        />
        <DateField
          label="Next salary date"
          min={today}
          value={salary.date}
          onChange={(date) => setSalary({ ...salary, date })}
        />
      </>
    ),
    rent: (
      <>
        <MoneyField
          label="Monthly rent"
          value={rent.amount}
          onChange={(amount) => setRent({ ...rent, amount })}
        />
        <DateField
          label="Next due date"
          min={today}
          value={rent.date}
          onChange={(date) => setRent({ ...rent, date })}
        />
      </>
    ),
    bills: (
      <>
        {bills.map((item, i) => (
          <Added
            key={i}
            title={item.name}
            detail={`${formatINR(item.amount)}, next due ${formatDay(item.date)}`}
            onRemove={() => setBills(without(bills, i))}
          />
        ))}
        <TextField
          label="Bill name"
          placeholder="Internet"
          value={bill.name}
          onChange={(name) => setBill({ ...bill, name })}
        />
        <SelectField
          label="Category"
          value={bill.categoryId}
          onChange={(categoryId) => setBill({ ...bill, categoryId })}
          options={CATEGORIES.map((c) => ({ value: c.id, label: categoryName(c.id) }))}
        />
        <MoneyField
          label="Usual monthly amount"
          value={bill.amount}
          onChange={(amount) => setBill({ ...bill, amount })}
        />
        <DateField
          label="Next due date"
          min={today}
          value={bill.date}
          onChange={(date) => setBill({ ...bill, date })}
        />
        <Button
          variant="soft"
          className="w-full"
          onClick={() =>
            attempt(() => {
              const added = readBill();
              setBills([...bills, added]);
              setBill(emptyBill);
            })
          }
        >
          Add another bill
        </Button>
      </>
    ),
    cards: (
      <>
        {cards.map((item, i) => (
          <Added
            key={i}
            title={item.name}
            detail={`${formatINR(item.outstanding)} outstanding`}
            onRemove={() => setCards(without(cards, i))}
          />
        ))}
        <div className="grid grid-cols-2 gap-3">
          <TextField
            label="Card nickname"
            value={card.name}
            onChange={(name) => setCard({ ...card, name })}
          />
          <TextField
            label="Bank"
            value={card.bank}
            onChange={(value) => setCard({ ...card, bank: value })}
          />
          <TextField
            label="Billing day"
            inputMode="numeric"
            placeholder="1–31"
            value={card.billingDay}
            onChange={(billingDay) => setCard({ ...card, billingDay })}
          />
          <TextField
            label="Payment due day"
            inputMode="numeric"
            placeholder="1–31"
            value={card.dueDay}
            onChange={(dueDay) => setCard({ ...card, dueDay })}
          />
        </div>
        <MoneyField
          label="Outstanding today"
          value={card.outstanding}
          onChange={(outstanding) => setCard({ ...card, outstanding })}
          hint="Everything owed, including purchases not yet billed."
        />
        <MoneyField
          label="Credit limit (optional)"
          value={card.limit}
          onChange={(limit) => setCard({ ...card, limit })}
        />
        <Button
          variant="soft"
          className="w-full"
          onClick={() =>
            attempt(() => {
              const added = readCard();
              setCards([...cards, added]);
              setCard(emptyCard);
            })
          }
        >
          Add another card
        </Button>
      </>
    ),
    budget: (
      <>
        <MoneyField label="Monthly budget" value={budgetTotal} onChange={setBudgetTotal} />
        <Segmented
          label="Start in"
          value={budgetMonth}
          onChange={setBudgetMonth}
          options={[thisMonth, nextMonth].map((m) => ({ value: m, label: formatMonth(m) }))}
        />
        <Card>
          <p className="mb-2 text-sm text-muted">
            A starting split. You can change all of it later.
          </p>
          <ul className="text-sm">
            {preview.envelopes.map((e) => (
              <li key={e.id} className="flex justify-between gap-3 py-1.5">
                <span>{e.name}</span>
                <span className="font-medium tabular-nums">{formatINR(e.allocation)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </>
    ),
    goals: (
      <>
        {GOAL_TEMPLATES.filter((t) => t.template !== 'custom').map((t) => {
          const on = picked.includes(t.template);
          const byMonth = t.template === 'parents' || t.template === 'investment';
          const suggestion = byMonth ? t.monthlyContribution : t.target;
          const Icon = t.icon;
          return (
            <div
              key={t.template}
              className={cx(
                'rounded-card border-2 bg-surface transition',
                on ? 'border-primary' : 'border-transparent',
              )}
            >
              <button
                type="button"
                aria-pressed={on}
                onClick={() =>
                  setPicked(on ? picked.filter((p) => p !== t.template) : [...picked, t.template])
                }
                className="flex min-h-18 w-full items-center gap-4 px-4 text-left"
              >
                <Icon aria-hidden className="shrink-0 text-gold" />
                <span>
                  <span className="block font-medium">{t.name}</span>
                  <span className="text-xs text-muted">{t.hint}</span>
                </span>
              </button>
              {on && (
                <div className="px-4 pb-4">
                  <MoneyField
                    label={byMonth ? 'Amount each month' : 'Target'}
                    placeholder={suggestion ? toAmountInput(suggestion) : '0'}
                    value={targets[t.template] ?? ''}
                    onChange={(value) => setTargets({ ...targets, [t.template]: value })}
                  />
                </div>
              )}
            </div>
          );
        })}
      </>
    ),
  };

  const [title, subtitle] = TITLES[step];
  return (
    <form
      noValidate
      onSubmit={submit}
      className="mx-auto flex min-h-dvh max-w-lg flex-col px-5 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-[calc(1rem+env(safe-area-inset-bottom))]"
    >
      {index > 0 && (
        <header className="mb-4 flex items-center gap-2">
          <IconButton
            label="Back"
            className="-ml-2"
            onClick={() => {
              setError(null);
              setIndex(index - 1);
            }}
          >
            <ChevronLeft />
          </IconButton>
          <div
            role="progressbar"
            aria-label="Setup progress"
            aria-valuemin={1}
            aria-valuemax={STEPS.length - 1}
            aria-valuenow={index}
            className="h-1.5 flex-1 overflow-hidden rounded-full bg-sunken"
          >
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-500"
              style={{ width: `${(index / (STEPS.length - 1)) * 100}%` }}
            />
          </div>
          <button type="button" onClick={skip} className="min-h-11 px-3 font-medium text-primary">
            Skip
          </button>
        </header>
      )}
      <div key={step} className="page flex flex-1 flex-col gap-5">
        {index > 0 && (
          <div>
            <h1 className="text-3xl leading-tight font-bold tracking-tight text-balance">
              {title}
            </h1>
            <p className="mt-2 text-muted">{subtitle}</p>
          </div>
        )}
        {content[step]}
      </div>
      <footer className="sticky bottom-0 -mx-5 mt-6 space-y-2 bg-bg/90 px-5 pt-3 pb-1 backdrop-blur">
        {error && (
          <p
            role="alert"
            className="rounded-2xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger"
          >
            {error}
          </p>
        )}
        <Button type="submit" className="w-full">
          {index === 0 ? 'Get started' : index === STEPS.length - 1 ? 'Finish' : 'Continue'}
        </Button>
        {index === 0 && (
          <div className="flex justify-center gap-2 text-sm font-medium text-primary">
            <button
              type="button"
              className="min-h-11 px-3"
              onClick={() => void finishSafely([...STEPS])}
            >
              Skip setup
            </button>
            <button
              type="button"
              className="min-h-11 px-3"
              onClick={() => fileInput.current?.click()}
            >
              Restore a backup
            </button>
          </div>
        )}
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          aria-label="Backup file"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void restore(file);
          }}
        />
      </footer>
    </form>
  );
}
