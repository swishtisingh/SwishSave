import { useMemo, useState } from 'react';
import { useApp, type EntryRequest } from '@/app/context';
import type { NewTransaction } from '@/data/actions';
import { CATEGORIES, type CategoryId } from '@/domain/categories';
import { addDays, type ISODate } from '@/domain/dates';
import { isCard, isSpendable } from '@/domain/ledger';
import { toAmountInput } from '@/domain/money';
import type {
  Account,
  PaymentMethod,
  Transaction,
  TransactionKind,
  TransactionOf,
} from '@/domain/schema';
import {
  Chip,
  DateField,
  FormError,
  requireAmount,
  requireDate,
  Segmented,
  SelectField,
  TextField,
} from '@/ui/form';
import { cx } from '@/ui/cx';
import { FormSheet } from '@/ui/Sheet';
import { CATEGORY_ICONS, KIND_LABELS, methodLabel, methodsFor } from './presentation';

type EntryKind = Exclude<TransactionKind, 'adjustment' | 'earmark'>;

const PRIMARY: { value: EntryKind; label: string }[] = [
  { value: 'expense', label: 'Expense' },
  { value: 'income', label: 'Income' },
  { value: 'transfer', label: 'Transfer' },
];
const SECONDARY: EntryKind[] = ['refund', 'money_back', 'card_payment', 'card_charge'];

interface Draft {
  kind: EntryKind;
  amount: string;
  date: string;
  description: string;
  notes: string;
  categoryId: CategoryId | null;
  accountId: string;
  toId: string;
  method: PaymentMethod;
  source: TransactionOf<'income'>['source'];
  chargeType: TransactionOf<'card_charge'>['chargeType'];
}

/** Which accounts each side of an entry may use. */
function choices(kind: EntryKind, accounts: Account[]): { from: Account[]; to: Account[] } {
  const cards = accounts.filter(isCard);
  const spendable = accounts.filter(isSpendable);
  const assets = accounts.filter((a) => !isCard(a));
  switch (kind) {
    case 'expense':
    case 'refund':
      return { from: [...spendable, ...cards], to: [] };
    case 'income':
    case 'money_back':
      return { from: assets.filter((a) => a.kind !== 'held'), to: [] };
    case 'transfer':
      return { from: assets, to: assets };
    case 'card_payment':
      return { from: spendable, to: cards };
    case 'card_charge':
      return { from: cards, to: [] };
  }
}

function draftFrom(tx: Transaction, blank: Draft): Draft {
  if (tx.kind === 'adjustment' || tx.kind === 'earmark') return blank;
  const base = {
    ...blank,
    kind: tx.kind,
    amount: toAmountInput(tx.amount),
    date: tx.date,
    description: tx.description,
    notes: tx.notes,
  };
  switch (tx.kind) {
    case 'expense':
      return {
        ...base,
        accountId: tx.accountId,
        categoryId: tx.categoryId,
        method: tx.paymentMethod,
      };
    case 'refund':
      return { ...base, accountId: tx.accountId, categoryId: tx.categoryId };
    case 'income':
      return { ...base, accountId: tx.accountId, source: tx.source };
    case 'money_back':
      return { ...base, accountId: tx.accountId };
    case 'transfer':
      return { ...base, accountId: tx.fromAccountId, toId: tx.toAccountId };
    case 'card_payment':
      return { ...base, accountId: tx.fromAccountId, toId: tx.cardId };
    case 'card_charge':
      return { ...base, accountId: tx.cardId, chargeType: tx.chargeType };
  }
}

function toTransaction(draft: Draft, today: ISODate, original: Transaction | null): NewTransaction {
  const amount = requireAmount(draft.amount);
  const date = requireDate(draft.date);
  if (date > today) {
    throw new FormError('That date is in the future. Add it under Bills to plan ahead.');
  }
  const base = {
    amount,
    date,
    description: draft.description.trim(),
    notes: draft.notes.trim(),
    link: original?.link ?? null,
  };
  const { accountId, toId } = draft;
  if (!accountId) throw new FormError('Choose an account.');
  const category = () => {
    if (!draft.categoryId) throw new FormError('Choose a category.');
    return draft.categoryId;
  };
  switch (draft.kind) {
    case 'expense':
      return {
        ...base,
        kind: 'expense',
        accountId,
        categoryId: category(),
        paymentMethod: draft.method,
      };
    case 'refund':
      return { ...base, kind: 'refund', accountId, categoryId: category() };
    case 'income':
      return { ...base, kind: 'income', accountId, source: draft.source };
    case 'money_back':
      return { ...base, kind: 'money_back', accountId };
    case 'transfer':
      if (!toId || toId === accountId) throw new FormError('Choose two different accounts.');
      return {
        ...base,
        kind: 'transfer',
        fromAccountId: accountId,
        toAccountId: toId,
        goalId: original?.kind === 'transfer' ? original.goalId : null,
      };
    case 'card_payment':
      if (!toId) throw new FormError('Choose the card you paid.');
      return { ...base, kind: 'card_payment', fromAccountId: accountId, cardId: toId };
    case 'card_charge':
      return { ...base, kind: 'card_charge', cardId: accountId, chargeType: draft.chargeType };
  }
}

/** Categories used most in recent entries come first, so the usual one is a single tap. */
function rankCategories(transactions: Transaction[], since: ISODate) {
  const uses = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.kind === 'expense' && tx.date >= since) {
      uses.set(tx.categoryId, (uses.get(tx.categoryId) ?? 0) + 1);
    }
  }
  return [...CATEGORIES].sort((a, b) => (uses.get(b.id) ?? 0) - (uses.get(a.id) ?? 0));
}

export function EntrySheet({ request, onClose }: { request: EntryRequest; onClose: () => void }) {
  const { data, today, actions, notify } = useApp();
  const original = request.mode === 'edit' ? request.transaction : null;

  const [draft, setDraft] = useState<Draft>(() => {
    const last = data.transactions
      .filter((tx) => tx.kind === 'expense')
      .reduce<TransactionOf<'expense'> | null>(
        (latest, tx) => (!latest || tx.createdAt > latest.createdAt ? tx : latest),
        null,
      );
    const active = data.accounts.filter((a) => !a.archived);
    const kind = (request.mode === 'new' && request.kind) || 'expense';
    const { from, to } = choices(kind as EntryKind, active);
    const wanted = request.mode === 'new' ? request.accountId : undefined;
    const account =
      from.find((a) => a.id === wanted) ?? from.find((a) => a.id === last?.accountId) ?? from[0];
    const blank: Draft = {
      kind: kind as EntryKind,
      amount: '',
      date: today,
      description: '',
      notes: '',
      categoryId: null,
      accountId: account?.id ?? '',
      toId: (to.find((a) => a.id === wanted) ?? to.find((a) => a.id !== account?.id))?.id ?? '',
      method: last && last.accountId === account?.id ? last.paymentMethod : methodsFor(account)[0]!,
      source: 'other',
      chargeType: 'finance_charge',
    };
    return original ? draftFrom(original, blank) : blank;
  });
  const patch = (change: Partial<Draft>) => setDraft((current) => ({ ...current, ...change }));

  const accounts = data.accounts.filter(
    (a) => !a.archived || a.id === draft.accountId || a.id === draft.toId,
  );
  const { from, to } = choices(draft.kind, accounts);
  const selected = accounts.find((a) => a.id === draft.accountId);
  const categories = useMemo(
    () => rankCategories(data.transactions, addDays(today, -90)),
    [data.transactions, today],
  );

  const setKind = (kind: EntryKind) => {
    const next = choices(kind, accounts);
    const account = next.from.find((a) => a.id === draft.accountId) ?? next.from[0];
    const target =
      next.to.find((a) => a.id === draft.toId && a.id !== account?.id) ??
      next.to.find((a) => a.id !== account?.id);
    patch({
      kind,
      accountId: account?.id ?? '',
      toId: target?.id ?? '',
      method: methodsFor(account)[0]!,
    });
  };

  const submit = async () => {
    const tx = toTransaction(draft, today, original);
    if (original) {
      await actions.updateTransaction({
        ...tx,
        id: original.id,
        createdAt: original.createdAt,
      } as Transaction);
    } else {
      await actions.addTransaction(tx);
    }
    notify(original ? 'Changes saved' : `${KIND_LABELS[tx.kind]} saved`);
  };

  const hasCategory = draft.kind === 'expense' || draft.kind === 'refund';
  const accountLabel =
    draft.kind === 'transfer' || draft.kind === 'card_payment'
      ? 'From'
      : draft.kind === 'income' || draft.kind === 'money_back'
        ? 'Received in'
        : draft.kind === 'card_charge'
          ? 'Card'
          : draft.kind === 'refund'
            ? 'Refunded to'
            : 'Paid with';

  return (
    <FormSheet
      title={original ? `Edit ${KIND_LABELS[draft.kind].toLowerCase()}` : 'Add'}
      onSubmit={submit}
      onClose={onClose}
    >
      {!original && (
        <div className="space-y-2">
          <Segmented label="Type" value={draft.kind} onChange={setKind} options={PRIMARY} />
          <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5">
            {SECONDARY.map((kind) => (
              <Chip key={kind} selected={draft.kind === kind} onClick={() => setKind(kind)}>
                {KIND_LABELS[kind]}
              </Chip>
            ))}
          </div>
        </div>
      )}

      <label className="flex items-baseline justify-center gap-1 font-round">
        <span className="sr-only">Amount in rupees</span>
        <span aria-hidden className="text-3xl text-muted">
          ₹
        </span>
        <input
          data-autofocus={original ? undefined : true}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          value={draft.amount}
          onChange={(event) => patch({ amount: event.target.value })}
          style={{ width: `${Math.max(2, draft.amount.length + 1)}ch` }}
          className="max-w-[80%] bg-transparent text-5xl font-bold outline-none placeholder:text-muted/40"
        />
      </label>

      {hasCategory && (
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Category</legend>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
            {categories.map(({ id, name }) => {
              const Icon = CATEGORY_ICONS[id];
              const active = draft.categoryId === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => patch({ categoryId: id })}
                  className={cx(
                    'flex min-h-18 flex-col items-center justify-center gap-1 rounded-2xl px-1 py-2 text-[0.6875rem] leading-tight font-medium transition active:scale-95',
                    active ? 'bg-primary text-on-primary' : 'bg-bg text-ink',
                  )}
                >
                  <Icon size={20} aria-hidden />
                  {name}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      {draft.kind === 'income' && (
        <SelectField
          label="Type of income"
          value={draft.source}
          onChange={(source) => patch({ source })}
          options={[
            { value: 'salary', label: 'Salary' },
            { value: 'recurring', label: 'Other recurring income' },
            { value: 'bonus', label: 'Bonus' },
            { value: 'interest', label: 'Interest' },
            { value: 'other', label: 'Other' },
          ]}
        />
      )}
      {draft.kind === 'money_back' && (
        <p className="rounded-2xl bg-sage-soft px-4 py-3 text-sm">
          For friends repaying you and similar. It adds to your balance but never counts as income.
        </p>
      )}
      {draft.kind === 'card_payment' && (
        <p className="rounded-2xl bg-sage-soft px-4 py-3 text-sm">
          Lowers your bank balance and what you owe. It isn't counted as spending again.
        </p>
      )}
      {draft.kind === 'card_charge' && (
        <SelectField
          label="Type of charge"
          value={draft.chargeType}
          onChange={(chargeType) => patch({ chargeType })}
          hint="Only record charges your bank has actually posted."
          options={[
            { value: 'finance_charge', label: 'Finance charge (interest)' },
            { value: 'gst', label: 'GST' },
            { value: 'fee', label: 'Other fee' },
          ]}
        />
      )}

      <fieldset>
        <legend className="mb-2 text-sm font-medium">{accountLabel}</legend>
        {from.length ? (
          <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5">
            {from.map((account) => (
              <Chip
                key={account.id}
                selected={draft.accountId === account.id}
                onClick={() => patch({ accountId: account.id, method: methodsFor(account)[0]! })}
              >
                {account.name}
              </Chip>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted">
            Add {draft.kind === 'card_charge' ? 'a card' : 'an account'} first, from the More tab.
          </p>
        )}
      </fieldset>

      {draft.kind === 'expense' && methodsFor(selected).length > 1 && (
        <SelectField
          label="Payment method"
          value={draft.method}
          onChange={(method) => patch({ method })}
          options={methodsFor(selected).map((value) => ({ value, label: methodLabel(value) }))}
        />
      )}

      {(draft.kind === 'transfer' || draft.kind === 'card_payment') && (
        <fieldset>
          <legend className="mb-2 text-sm font-medium">
            {draft.kind === 'transfer' ? 'To' : 'Card paid'}
          </legend>
          <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5">
            {to
              .filter((account) => account.id !== draft.accountId)
              .map((account) => (
                <Chip
                  key={account.id}
                  selected={draft.toId === account.id}
                  onClick={() => patch({ toId: account.id })}
                >
                  {account.name}
                </Chip>
              ))}
          </div>
          {to.filter((account) => account.id !== draft.accountId).length === 0 && (
            <p className="text-sm text-muted">
              Add {draft.kind === 'transfer' ? 'another account' : 'a card'} first, from the More
              tab.
            </p>
          )}
        </fieldset>
      )}

      <TextField
        label={hasCategory ? 'Merchant or description' : 'Description'}
        placeholder="Optional"
        value={draft.description}
        onChange={(description) => patch({ description })}
      />
      <DateField label="Date" max={today} value={draft.date} onChange={(date) => patch({ date })} />
      <TextField
        label="Notes"
        placeholder="Optional"
        maxLength={1000}
        value={draft.notes}
        onChange={(notes) => patch({ notes })}
      />
    </FormSheet>
  );
}
