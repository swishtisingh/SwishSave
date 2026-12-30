import { Plus, ReceiptText } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '@/app/context';
import { currentBills, isOpen, type Bill } from '@/domain/bills';
import { addDays, formatDay } from '@/domain/dates';
import { formatINR, sumBy, toAmountInput } from '@/domain/money';
import { coverUntil, nextIncome } from '@/domain/planner';
import type { Obligation } from '@/domain/schema';
import { Button, IconButton } from '@/ui/Button';
import { MoneyField, requireAmount } from '@/ui/form';
import { Card, EmptyState, Page, Row, SectionTitle } from '@/ui/layout';
import { FormSheet } from '@/ui/Sheet';
import { BillCard } from './BillCard';
import { ObligationSheet } from './ObligationSheet';
import { FREQUENCIES } from './presentation';

function AmountSheet({ bill, onClose }: { bill: Bill; onClose: () => void }) {
  const { actions, notify } = useApp();
  const [amount, setAmount] = useState(toAmountInput(bill.amount));
  return (
    <FormSheet
      title="This bill only"
      onClose={onClose}
      onSubmit={async () => {
        await actions.setBillAmount(bill, requireAmount(amount));
        notify('Amount updated');
      }}
    >
      <MoneyField
        label={`${bill.name}, due ${formatDay(bill.dueDate)}`}
        value={amount}
        onChange={setAmount}
        hint="Other months keep the usual amount."
      />
    </FormSheet>
  );
}

export function BillsPage() {
  const { data, today, actions, confirm, notify } = useApp();
  const [editing, setEditing] = useState<Obligation | 'new' | null>(null);
  const [adjusting, setAdjusting] = useState<Bill | null>(null);
  const bills = useMemo(() => currentBills(data, today), [data, today]);
  const open = bills.filter(isOpen);
  const until = coverUntil(nextIncome(data, today), today);
  const now = open.filter((bill) => bill.dueDate <= until);
  const later = open.filter((bill) => bill.dueDate > until);
  const needing = now.filter((bill) => bill.needed > 0);
  const recent = bills
    .filter((bill) => !isOpen(bill) && bill.dueDate >= addDays(today, -31))
    .reverse();

  const skip = async (bill: Bill) => {
    const confirmed = await confirm({
      title: `Skip this ${bill.name}?`,
      message: `The one due ${formatDay(bill.dueDate)} will be marked as skipped, with no payment recorded.`,
      confirmLabel: 'Skip it',
    });
    if (confirmed) await actions.setClosed(bill.key, true);
  };
  const renderBill = (bill: Bill) => (
    <div key={bill.key}>
      <BillCard bill={bill} />
      {bill.source === 'obligation' && (
        <div className="flex justify-end gap-1 px-2 text-sm font-medium text-muted">
          <button type="button" className="min-h-11 px-3" onClick={() => setAdjusting(bill)}>
            Change amount
          </button>
          <button type="button" className="min-h-11 px-3" onClick={() => void skip(bill)}>
            Skip
          </button>
        </div>
      )}
    </div>
  );

  return (
    <Page
      title="Bills"
      back="/more"
      action={
        <IconButton label="Add a bill" onClick={() => setEditing('new')}>
          <Plus />
        </IconButton>
      }
    >
      {now.length > 0 && (
        <Card>
          <SectionTitle>Due by {formatDay(until)}</SectionTitle>
          <dl>
            <Row label="Left to pay" value={formatINR(sumBy(now, (b) => b.remaining))} />
            <Row label="Set aside" value={formatINR(sumBy(now, (b) => b.reserved))} />
            <Row strong label="Still needed" value={formatINR(sumBy(now, (b) => b.needed))} />
          </dl>
          {needing.length > 0 && (
            <Button
              variant="soft"
              className="mt-3 w-full"
              onClick={async () => {
                await actions.reserveInFull(needing);
                notify('Set aside for these bills');
              }}
            >
              Set aside for these bills
            </Button>
          )}
        </Card>
      )}
      {now.map(renderBill)}
      {later.length > 0 && <SectionTitle>Later</SectionTitle>}
      {later.map(renderBill)}
      {data.obligations.length === 0 && open.length === 0 && (
        <EmptyState
          icon={ReceiptText}
          title="No bills yet"
          action={<Button onClick={() => setEditing('new')}>Add a bill</Button>}
        >
          Add rent, utilities, subscriptions and planned purchases, so their money is never spent by
          accident.
        </EmptyState>
      )}

      {data.obligations.length > 0 && (
        <Card>
          <SectionTitle>All schedules</SectionTitle>
          <ul className="divide-y divide-line">
            {data.obligations.map((obligation) => (
              <li key={obligation.id}>
                <button
                  type="button"
                  onClick={() => setEditing(obligation)}
                  className="flex min-h-14 w-full items-center justify-between gap-3 text-left"
                >
                  <span>
                    <span className="block font-medium">{obligation.name}</span>
                    <span className="text-xs text-muted">
                      {FREQUENCIES.find((f) => f.value === obligation.frequency)!.label}
                    </span>
                  </span>
                  <span className="tabular-nums">{formatINR(obligation.amount)}</span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {recent.length > 0 && (
        <Card>
          <SectionTitle>Recently settled</SectionTitle>
          <ul className="divide-y divide-line">
            {recent.map((bill) => (
              <li
                key={bill.key}
                className="flex min-h-12 items-center justify-between gap-3 text-sm"
              >
                <span>
                  {bill.name} <span className="text-muted">{formatDay(bill.dueDate)}</span>
                </span>
                {bill.status === 'closed' ? (
                  <button
                    type="button"
                    className="min-h-11 font-semibold text-primary"
                    onClick={() => void actions.setClosed(bill.key, false)}
                  >
                    Undo skip
                  </button>
                ) : (
                  <span className="text-muted">Paid {formatINR(bill.paid)}</span>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
      {editing && (
        <ObligationSheet
          obligation={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
      {adjusting && <AmountSheet bill={adjusting} onClose={() => setAdjusting(null)} />}
    </Page>
  );
}
