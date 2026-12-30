import { Plus, WalletCards } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '@/app/context';
import { addDays, formatFullDate, formatRelativeDay } from '@/domain/dates';
import { isSpendable, postings } from '@/domain/ledger';
import { formatINR } from '@/domain/money';
import { expectedIncome, planSummary, type ExpectedIncome } from '@/domain/planner';
import type { IncomeSource, Transaction } from '@/domain/schema';
import { Button, IconButton } from '@/ui/Button';
import { Badge, Card, EmptyState, Page, Row, SectionTitle } from '@/ui/layout';
import { FREQUENCIES } from '../bills/presentation';
import { AllocationSheet } from './AllocationSheet';
import { INCOME_TYPES, IncomeSheet } from './IncomeSheet';
import { ReceiveSheet } from './ReceiveSheet';

export function PlannerPage() {
  const { data, today, actions, confirm } = useApp();
  const [editing, setEditing] = useState<IncomeSource | 'new' | null>(null);
  const [receiving, setReceiving] = useState<ExpectedIncome | null>(null);
  const [allocatingId, setAllocatingId] = useState<string | null>(null);
  const expected = useMemo(() => expectedIncome(data, today, addDays(today, 45)), [data, today]);
  const received = useMemo(() => {
    const spendable = new Set(data.accounts.filter(isSpendable).map((a) => a.id));
    const isIncoming = (tx: Transaction) =>
      tx.kind === 'income' || tx.kind === 'money_back' || tx.link?.startsWith('inc:');
    return data.transactions
      .filter(
        (tx) =>
          isIncoming(tx) &&
          tx.date >= addDays(today, -62) &&
          postings(tx).some((p) => p.delta > 0 && spendable.has(p.accountId)),
      )
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [data, today]);
  const allocating = data.transactions.find((tx) => tx.id === allocatingId);

  return (
    <Page
      title="Salary planner"
      back="/more"
      action={
        <IconButton label="Add expected income" onClick={() => setEditing('new')}>
          <Plus />
        </IconButton>
      }
    >
      {data.incomeSources.length === 0 && received.length === 0 && (
        <EmptyState
          icon={WalletCards}
          title="When does money come in?"
          action={<Button onClick={() => setEditing('new')}>Add your salary</Button>}
        >
          Add your salary and any one-off income. Once it arrives, give every rupee a job.
        </EmptyState>
      )}

      {expected.length > 0 && (
        <section className="space-y-3">
          <SectionTitle>Expected, not received yet</SectionTitle>
          {expected.map((item) => (
            <article key={item.key} className="rounded-card border border-dashed border-sage p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-semibold">{item.source.name}</h3>
                  <p className="text-sm text-muted">
                    {formatFullDate(item.date)}, {formatRelativeDay(item.date, today)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-round text-xl font-bold text-muted">
                    {formatINR(item.amount)}
                  </p>
                  {item.overdue && <Badge tone="warn">Late</Badge>}
                </div>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button
                  size="sm"
                  variant="plain"
                  onClick={async () => {
                    const confirmed = await confirm({
                      title: "This one isn't coming?",
                      message: `${item.source.name} on ${formatFullDate(item.date)} will no longer be expected.`,
                      confirmLabel: 'Remove it',
                    });
                    if (confirmed) await actions.setClosed(item.key, true);
                  }}
                >
                  Not coming
                </Button>
                <Button size="sm" onClick={() => setReceiving(item)}>
                  Mark received
                </Button>
              </div>
            </article>
          ))}
        </section>
      )}

      {received.length > 0 && (
        <section className="space-y-3">
          <SectionTitle>Received</SectionTitle>
          {received.map((tx) => {
            const plan = data.allocationPlans.find((p) => p.id === tx.id);
            const summary = planSummary(tx.amount, plan?.lines ?? []);
            return (
              <Card key={tx.id}>
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="font-semibold">{tx.description || 'Income'}</h3>
                  <span className="text-sm text-muted">{formatFullDate(tx.date)}</span>
                </div>
                <dl className="my-2 text-sm">
                  <Row label="Received" value={formatINR(summary.received)} />
                  {plan && (
                    <>
                      <Row
                        label="Essentials"
                        value={formatINR(summary.essential && -summary.essential)}
                      />
                      <Row label="Debt" value={formatINR(summary.debt && -summary.debt)} />
                      <Row label="Savings" value={formatINR(summary.savings && -summary.savings)} />
                    </>
                  )}
                  <Row strong label="Unallocated" value={formatINR(summary.unallocated)} />
                </dl>
                <Button
                  variant={plan ? 'soft' : 'primary'}
                  className="w-full"
                  onClick={() => setAllocatingId(tx.id)}
                >
                  {plan ? 'Edit plan' : 'Allocate it'}
                </Button>
              </Card>
            );
          })}
        </section>
      )}

      {data.incomeSources.length > 0 && (
        <Card>
          <SectionTitle>Income schedules</SectionTitle>
          <ul className="divide-y divide-line">
            {data.incomeSources.map((source) => (
              <li key={source.id}>
                <button
                  type="button"
                  onClick={() => setEditing(source)}
                  className="flex min-h-14 w-full items-center justify-between gap-3 text-left"
                >
                  <span>
                    <span className="block font-medium">{source.name}</span>
                    <span className="text-xs text-muted">
                      {INCOME_TYPES.find((t) => t.value === source.type)!.label},{' '}
                      {FREQUENCIES.find((f) => f.value === source.frequency)!.label.toLowerCase()}
                    </span>
                  </span>
                  <span className="tabular-nums">{formatINR(source.amount)}</span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {editing && (
        <IncomeSheet source={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
      )}
      {receiving && (
        <ReceiveSheet
          expected={receiving}
          onClose={() => setReceiving(null)}
          onReceived={setAllocatingId}
        />
      )}
      {allocating && !receiving && (
        <AllocationSheet income={allocating} onClose={() => setAllocatingId(null)} />
      )}
    </Page>
  );
}
