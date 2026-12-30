import { useState } from 'react';
import { useApp } from '@/app/context';
import { toAmountInput } from '@/domain/money';
import type { ExpectedIncome } from '@/domain/planner';
import { DateField, FormError, MoneyField, requireAmount, requireDate } from '@/ui/form';
import { FormSheet } from '@/ui/Sheet';

export function ReceiveSheet({
  expected,
  onClose,
  onReceived,
}: {
  expected: ExpectedIncome;
  onClose: () => void;
  onReceived: (transactionId: string) => void;
}) {
  const { today, actions, notify } = useApp();
  const [amount, setAmount] = useState(toAmountInput(expected.amount));
  const [date, setDate] = useState(expected.date <= today ? expected.date : today);
  return (
    <FormSheet
      title={`${expected.source.name} received`}
      submitLabel="Confirm"
      onClose={onClose}
      onSubmit={async () => {
        const received = requireDate(date);
        if (received > today) throw new FormError('Mark it received once the money has arrived.');
        onReceived(await actions.receive(expected, requireAmount(amount), received));
        notify('Added to your balance');
      }}
    >
      <p className="text-sm text-muted">
        Check your bank first. This adds the money to your actual balance.
      </p>
      <MoneyField label="Amount received" value={amount} onChange={setAmount} />
      <DateField label="Received on" max={today} value={date} onChange={setDate} />
    </FormSheet>
  );
}
