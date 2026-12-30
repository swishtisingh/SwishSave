import { useState } from 'react';
import { useApp } from '@/app/context';
import { reallocate } from '@/domain/budget';
import { formatINR } from '@/domain/money';
import type { Budget } from '@/domain/schema';
import { FormError, MoneyField, requireAmount, SelectField } from '@/ui/form';
import { FormSheet } from '@/ui/Sheet';

export function MoveMoneySheet({ budget, onClose }: { budget: Budget; onClose: () => void }) {
  const { actions, notify } = useApp();
  const [fromId, setFromId] = useState(budget.envelopes[0]?.id ?? '');
  const [toId, setToId] = useState(budget.envelopes[1]?.id ?? '');
  const [amount, setAmount] = useState('');
  const options = budget.envelopes.map((e) => ({
    value: e.id,
    label: `${e.name} (${formatINR(e.allocation)})`,
  }));
  return (
    <FormSheet
      title="Move money"
      submitLabel="Move"
      onClose={onClose}
      onSubmit={async () => {
        const paise = requireAmount(amount);
        let next: Budget;
        try {
          next = reallocate(budget, fromId, toId, paise);
        } catch (error) {
          throw new FormError((error as Error).message);
        }
        await actions.saveBudget(next);
        notify('Money moved');
      }}
    >
      <p className="text-sm text-muted">Your total budget stays the same.</p>
      <SelectField label="From" value={fromId} onChange={setFromId} options={options} />
      <SelectField label="To" value={toId} onChange={setToId} options={options} />
      <MoneyField label="Amount" value={amount} onChange={setAmount} />
    </FormSheet>
  );
}
