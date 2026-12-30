import { Info } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '@/app/context';
import { estimateInterest, interestStart } from '@/domain/cards';
import { addDays, daysBetween, formatDay, formatFullDate, isISODate } from '@/domain/dates';
import { formatINR } from '@/domain/money';
import type { CardAccount } from '@/domain/schema';
import { DateField } from '@/ui/form';
import { Badge, Card, Notice, Row, SectionTitle } from '@/ui/layout';
import { formatRate } from './presentation';

export function InterestEstimator({
  card,
  dueDate,
}: {
  card: CardAccount;
  dueDate: string | null;
}) {
  const { data, today } = useApp();
  const [until, setUntil] = useState(() =>
    dueDate && dueDate > today ? addDays(dueDate, 1) : addDays(today, 1),
  );
  const from = interestStart(card.id, data.statements, data.transactions, today);
  const valid = isISODate(until) && until > from && daysBetween(from, until) <= 1100;
  const estimate = valid
    ? estimateInterest(data.transactions, card.id, card.monthlyRateBps, from, until)
    : null;
  return (
    <Card>
      <SectionTitle action={<Badge tone="warn">Estimate</Badge>}>
        If you don't pay in full
      </SectionTitle>
      <DateField label="Interest up to" value={until} onChange={setUntil} />
      {estimate ? (
        <dl className="my-3">
          <Row
            label="Interest"
            hint={`${formatRate(card.monthlyRateBps)} a month, on each day's balance from ${formatDay(from)}`}
            value={formatINR(estimate.interest)}
          />
          <Row label="GST at 18%" value={formatINR(estimate.gst)} />
          <Row strong label="Estimated total" value={formatINR(estimate.total)} />
        </dl>
      ) : (
        <p className="my-3 text-sm text-muted">
          Choose a date after {formatFullDate(from)}, within the next three years.
        </p>
      )}
      <Notice>
        <Info size={16} aria-hidden className="mr-1.5 inline align-[-3px]" />
        This is not a bank charge. Paying the full statement by its due date normally avoids
        interest. When your bank posts a real charge, record it as a card charge.
      </Notice>
      {!card.rateVerified && (
        <div className="mt-2">
          <Notice tone="warn">
            You haven't confirmed the {formatRate(card.monthlyRateBps)} rate. Check it on your
            statement, then update the card.
          </Notice>
        </div>
      )}
    </Card>
  );
}
