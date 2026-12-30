import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '@/app/context';
import { currentBills } from '@/domain/bills';
import { formatINR, parseRupees, toAmountInput } from '@/domain/money';
import { coverUntil, nextIncome, planSummary, suggestLines } from '@/domain/planner';
import type { AllocationLine, Transaction } from '@/domain/schema';
import { newId } from '@/lib/id';
import { Button } from '@/ui/Button';
import { requireAmount, SelectField, TextField } from '@/ui/form';
import { Notice, Row } from '@/ui/layout';
import { FormSheet } from '@/ui/Sheet';

type DraftLine = Omit<AllocationLine, 'amount'> & { text: string };

const BUCKETS: { value: AllocationLine['bucket']; label: string }[] = [
  { value: 'essential', label: 'Essentials' },
  { value: 'debt', label: 'Debt' },
  { value: 'savings', label: 'Savings' },
];
const EFFECT = {
  bill: 'Set aside for this bill',
  goal: 'Set aside for this goal',
  plan: 'Plan only',
} as const;

export function AllocationSheet({ income, onClose }: { income: Transaction; onClose: () => void }) {
  const { data, today, actions, notify } = useApp();
  const [lines, setLines] = useState<DraftLine[]>(() => {
    const saved = data.allocationPlans.find((plan) => plan.id === income.id)?.lines ?? [];
    const known = new Set(saved.map((line) => line.id));
    const suggested = suggestLines(
      currentBills(data, today),
      data.goals,
      coverUntil(nextIncome(data, today), today),
    ).filter((line) => !known.has(line.id));
    return [...saved, ...suggested].map(({ amount, ...line }) => ({
      ...line,
      text: amount ? toAmountInput(amount) : '',
    }));
  });
  const [custom, setCustom] = useState('');
  const [customBucket, setCustomBucket] = useState<AllocationLine['bucket']>('essential');

  const summary = planSummary(
    income.amount,
    lines.map(({ text, ...line }) => ({ ...line, amount: Math.max(0, parseRupees(text) ?? 0) })),
  );

  return (
    <FormSheet
      title="Allocate income"
      onClose={onClose}
      onSubmit={async () => {
        const next = lines
          .map(({ text, ...line }) => ({
            ...line,
            amount: text.trim() ? requireAmount(text, line.label, { allowZero: true }) : 0,
          }))
          .filter((line) => line.amount > 0);
        await actions.savePlan(income.id, next, today);
        notify('Plan saved');
      }}
    >
      <div className="sticky -top-5 z-10 -mx-5 -mt-5 border-b border-line bg-surface px-5 py-3">
        <dl className="text-sm">
          <Row label="Received" value={formatINR(income.amount)} />
          <Row label="Essentials" value={formatINR(summary.essential && -summary.essential)} />
          <Row label="Debt" value={formatINR(summary.debt && -summary.debt)} />
          <Row label="Savings" value={formatINR(summary.savings && -summary.savings)} />
          <Row strong label="Unallocated" value={formatINR(summary.unallocated)} />
        </dl>
        {summary.unallocated < 0 && (
          <p role="alert" className="mt-1 text-sm font-medium text-danger">
            You've allocated more than you received.
          </p>
        )}
      </div>

      {BUCKETS.map((bucket) => (
        <fieldset key={bucket.value} className="space-y-2">
          <legend className="mb-2 font-semibold">{bucket.label}</legend>
          {lines
            .filter((line) => line.bucket === bucket.value)
            .map((line) => (
              <label key={line.id} className="flex items-center gap-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{line.label}</span>
                  <span className="text-xs text-muted">{EFFECT[line.target.type]}</span>
                </span>
                <span className="flex min-h-12 w-36 items-center rounded-2xl border border-line bg-bg px-3 focus-within:border-primary">
                  <span aria-hidden className="text-muted">
                    ₹
                  </span>
                  <input
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0"
                    value={line.text}
                    onChange={(event) => {
                      const text = event.target.value;
                      setLines((all) => all.map((l) => (l.id === line.id ? { ...l, text } : l)));
                    }}
                    className="w-full bg-transparent pl-2 text-right tabular-nums outline-none"
                  />
                </span>
              </label>
            ))}
        </fieldset>
      ))}

      <div className="space-y-3 rounded-2xl bg-bg p-4">
        <TextField label="Add your own line" value={custom} onChange={setCustom} />
        <SelectField
          label="Group"
          value={customBucket}
          onChange={setCustomBucket}
          options={BUCKETS}
        />
        <Button
          size="sm"
          variant="soft"
          disabled={!custom.trim()}
          onClick={() => {
            setLines((all) => [
              ...all,
              {
                id: newId(),
                label: custom.trim(),
                bucket: customBucket,
                text: '',
                target: { type: 'plan' },
              },
            ]);
            setCustom('');
          }}
        >
          <Plus size={16} aria-hidden /> Add line
        </Button>
      </div>
      <Notice>
        Lines for bills and goals really set money aside, so they lower what's safe to spend. "Plan
        only" lines are a guide. To turn one into a real reservation, add it as a bill or a goal.
      </Notice>
    </FormSheet>
  );
}
