import { ListFilter, ReceiptText, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '@/app/context';
import { CATEGORIES, categoryName } from '@/domain/categories';
import { formatWeekday, monthOf } from '@/domain/dates';
import { newestFirst, spendingOf } from '@/domain/ledger';
import { formatINR, sum } from '@/domain/money';
import type { PaymentMethod, Transaction } from '@/domain/schema';
import { groupBy } from '@/lib/groupBy';
import { Button, IconButton } from '@/ui/Button';
import { SelectField } from '@/ui/form';
import { Card, EmptyState, MonthNav, Page, SectionTitle } from '@/ui/layout';
import { KIND_LABELS, PAYMENT_METHODS } from './presentation';
import { TransactionRow } from './TransactionRow';
import { TransactionSheet } from './TransactionSheet';

export function ActivityPage() {
  const { data, today, openEntry } = useApp();
  const [month, setMonth] = useState(() => monthOf(today));
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [method, setMethod] = useState<PaymentMethod | ''>('');
  const [showFilters, setShowFilters] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const open = data.transactions.find((tx) => tx.id === openId);

  const filtered = useMemo(() => {
    const words = query.trim().toLowerCase();
    const names = new Map(data.accounts.map((a) => [a.id, a.name]));
    const matches = (tx: Transaction) => {
      // A search looks through every month; otherwise only the one shown.
      if (!words && monthOf(tx.date) !== month) return false;
      if (category && spendingOf(tx)?.categoryId !== category) return false;
      if (method && !(tx.kind === 'expense' && tx.paymentMethod === method)) return false;
      if (!words) return true;
      const spending = spendingOf(tx);
      return [
        tx.description,
        tx.notes,
        KIND_LABELS[tx.kind],
        spending ? categoryName(spending.categoryId) : '',
        'accountId' in tx ? names.get(tx.accountId) : '',
        formatINR(tx.amount),
        String(tx.amount / 100),
      ].some((value) => value?.toLowerCase().includes(words));
    };
    return data.transactions.filter(matches).sort(newestFirst);
  }, [data, month, query, category, method]);

  const days = groupBy(filtered, (tx) => tx.date);
  const totals = new Map<string, number>();
  for (const tx of filtered) {
    const spending = spendingOf(tx);
    if (spending) {
      totals.set(spending.categoryId, (totals.get(spending.categoryId) ?? 0) + spending.amount);
    }
  }
  const filtering = Boolean(query || category || method);

  return (
    <Page
      title="Activity"
      action={
        <IconButton
          label={showFilters ? 'Hide filters' : 'Show filters'}
          aria-expanded={showFilters}
          onClick={() => setShowFilters((shown) => !shown)}
          className={category || method ? 'bg-sage-soft' : ''}
        >
          <ListFilter size={22} />
        </IconButton>
      }
    >
      <div className="relative">
        <Search size={18} aria-hidden className="absolute inset-y-0 left-4 my-auto text-muted" />
        <input
          type="search"
          aria-label="Search all transactions"
          placeholder="Search all months"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="min-h-12 w-full appearance-none rounded-full bg-surface pr-4 pl-11 shadow-card"
        />
      </div>
      {showFilters && (
        <Card className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Category"
            value={category}
            onChange={setCategory}
            options={[
              { value: '', label: 'All categories' },
              ...CATEGORIES.map((c) => ({ value: c.id, label: c.name })),
            ]}
          />
          <SelectField
            label="Payment method"
            value={method}
            onChange={setMethod}
            options={[{ value: '', label: 'All methods' }, ...PAYMENT_METHODS]}
          />
        </Card>
      )}
      {!query && <MonthNav month={month} onChange={setMonth} />}
      {filtering && (
        <Button
          size="sm"
          variant="plain"
          onClick={() => {
            setQuery('');
            setCategory('');
            setMethod('');
          }}
        >
          <X size={16} aria-hidden /> Clear search and filters
        </Button>
      )}

      {totals.size > 0 && (
        <Card>
          <details>
            <summary className="flex min-h-8 items-center justify-between font-semibold">
              Total spent
              <span className="tabular-nums">{formatINR(sum(totals.values()))}</span>
            </summary>
            <ul className="mt-2 border-t border-line pt-2">
              {[...totals]
                .sort((a, b) => b[1] - a[1])
                .map(([id, amount]) => (
                  <li key={id} className="flex justify-between py-1.5 text-sm">
                    <span className="text-muted">{categoryName(id)}</span>
                    <span className="tabular-nums">{formatINR(amount)}</span>
                  </li>
                ))}
            </ul>
          </details>
        </Card>
      )}

      {days.length === 0 &&
        (filtering ? (
          <EmptyState icon={Search} title="No matches">
            Try a different word, or clear the filters.
          </EmptyState>
        ) : (
          <EmptyState
            icon={ReceiptText}
            title="Nothing here yet"
            action={<Button onClick={() => openEntry()}>Add an expense</Button>}
          >
            Entries for this month will appear here, newest first.
          </EmptyState>
        ))}
      {days.map(([date, entries]) => (
        <section key={date}>
          <SectionTitle>
            <span className="text-sm text-muted">{formatWeekday(date)}</span>
          </SectionTitle>
          <div className="divide-y divide-line rounded-card bg-surface px-4 py-1 shadow-card">
            {entries.map((tx) => (
              <TransactionRow key={tx.id} tx={tx} onOpen={() => setOpenId(tx.id)} />
            ))}
          </div>
        </section>
      ))}
      {open && <TransactionSheet tx={open} onClose={() => setOpenId(null)} />}
    </Page>
  );
}
