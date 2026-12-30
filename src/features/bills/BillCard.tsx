import { useState } from 'react';
import { useApp } from '@/app/context';
import { isOpen, type Bill } from '@/domain/bills';
import { formatDay, formatRelativeDay } from '@/domain/dates';
import { formatINR, percentOf } from '@/domain/money';
import { Button } from '@/ui/Button';
import { Badge } from '@/ui/layout';
import { ProgressBar } from '@/ui/progress';
import { PayBillSheet } from './PayBillSheet';
import { billStatus } from './presentation';
import { ReserveSheet } from './ReserveSheet';

/** A bill with its amount due, reserved and still needed, plus the actions for it. */
export function BillCard({ bill }: { bill: Bill }) {
  const { today } = useApp();
  const [sheet, setSheet] = useState<'pay' | 'reserve' | null>(null);
  const status = billStatus(bill);
  return (
    <article className="rounded-card bg-surface p-4 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate font-semibold">{bill.name}</h3>
          <p className="text-sm text-muted">
            {formatDay(bill.dueDate)}, {formatRelativeDay(bill.dueDate, today)}
          </p>
        </div>
        <Badge tone={status.tone}>{status.label}</Badge>
      </div>
      {isOpen(bill) ? (
        <>
          <dl className="my-3 grid grid-cols-3 gap-2 text-sm">
            <div>
              <dt className="text-xs text-muted">Due</dt>
              <dd className="font-semibold tabular-nums">{formatINR(bill.remaining)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Set aside</dt>
              <dd className="font-semibold tabular-nums">{formatINR(bill.reserved)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Still needed</dt>
              <dd className="font-semibold tabular-nums">{formatINR(bill.needed)}</dd>
            </div>
          </dl>
          <ProgressBar
            label={`${bill.name} set aside`}
            percent={percentOf(bill.reserved, bill.remaining)}
          />
          {bill.paid > 0 && (
            <p className="mt-2 text-xs text-muted">
              {formatINR(bill.paid)} of {formatINR(bill.amount)} already paid
            </p>
          )}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button size="sm" variant="plain" onClick={() => setSheet('reserve')}>
              Set aside
            </Button>
            <Button size="sm" onClick={() => setSheet('pay')}>
              Record payment
            </Button>
          </div>
        </>
      ) : (
        <p className="mt-2 text-sm text-muted">{formatINR(bill.amount)}</p>
      )}
      {sheet === 'pay' && <PayBillSheet bill={bill} onClose={() => setSheet(null)} />}
      {sheet === 'reserve' && <ReserveSheet bill={bill} onClose={() => setSheet(null)} />}
    </article>
  );
}
