import { useState } from 'react';
import { useApp } from '@/app/context';
import { CATEGORIES, type CategoryId } from '@/domain/categories';
import { toAmountInput } from '@/domain/money';
import type { Frequency, Obligation } from '@/domain/schema';
import { newId } from '@/lib/id';
import { Button } from '@/ui/Button';
import {
  DateField,
  FormError,
  MoneyField,
  requireAmount,
  requireDate,
  requireText,
  SelectField,
  TextField,
} from '@/ui/form';
import { FormSheet } from '@/ui/Sheet';
import { BILL_KINDS, FREQUENCIES } from './presentation';

const DEFAULT_CATEGORY: Record<Obligation['kind'], CategoryId> = {
  rent: 'rent',
  bill: 'electricity',
  subscription: 'subscriptions',
  planned: 'shopping',
};

export function ObligationSheet({
  obligation,
  onClose,
}: {
  obligation: Obligation | null;
  onClose: () => void;
}) {
  const { today, actions, confirm, notify } = useApp();
  const [name, setName] = useState(obligation?.name ?? '');
  const [kind, setKind] = useState<Obligation['kind']>(obligation?.kind ?? 'bill');
  const [amount, setAmount] = useState(obligation ? toAmountInput(obligation.amount) : '');
  const [categoryId, setCategoryId] = useState<CategoryId>(obligation?.categoryId ?? 'electricity');
  const [frequency, setFrequency] = useState<Frequency>(obligation?.frequency ?? 'monthly');
  const [startDate, setStartDate] = useState(obligation?.startDate ?? today);
  const [endDate, setEndDate] = useState(obligation?.endDate ?? '');

  return (
    <FormSheet
      title={obligation ? 'Edit bill' : 'New bill'}
      onClose={onClose}
      onSubmit={async () => {
        const next: Obligation = {
          id: obligation?.id ?? newId(),
          name: requireText(name, 'a name'),
          kind,
          amount: requireAmount(amount),
          categoryId,
          frequency,
          startDate: requireDate(startDate, 'the first due date'),
          endDate: endDate ? requireDate(endDate, 'an end date') : null,
        };
        if (next.endDate && next.endDate < next.startDate) {
          throw new FormError('The end date must be after the first due date.');
        }
        await actions.saveObligation(next);
        notify('Bill saved');
      }}
    >
      <TextField label="Name" placeholder="Electricity" value={name} onChange={setName} />
      <SelectField
        label="Type"
        value={kind}
        onChange={(next) => {
          setKind(next);
          setCategoryId(DEFAULT_CATEGORY[next]);
          if (next === 'planned') setFrequency('once');
        }}
        options={BILL_KINDS}
      />
      <MoneyField
        label="Usual amount"
        value={amount}
        onChange={setAmount}
        hint="If it varies, enter a typical amount. You can change each one when it arrives."
      />
      <SelectField
        label="Spending category"
        value={categoryId}
        onChange={setCategoryId}
        options={CATEGORIES.map((c) => ({ value: c.id, label: c.name }))}
      />
      <SelectField
        label="Repeats"
        value={frequency}
        onChange={setFrequency}
        options={FREQUENCIES}
      />
      <DateField
        label={frequency === 'once' ? 'Due date' : 'First due date'}
        value={startDate}
        onChange={setStartDate}
        hint={obligation ? 'Changing this restarts the schedule from the new date.' : undefined}
      />
      {frequency !== 'once' && (
        <DateField label="Ends on (optional)" value={endDate} onChange={setEndDate} />
      )}
      {obligation && (
        <Button
          variant="danger"
          className="w-full"
          onClick={async () => {
            const confirmed = await confirm({
              title: `Delete ${obligation.name}?`,
              message:
                'Future dues disappear and money set aside is released. Payments already recorded stay in your history.',
              confirmLabel: 'Delete bill',
            });
            if (!confirmed) return;
            await actions.deleteObligation(obligation.id);
            onClose();
          }}
        >
          Delete bill
        </Button>
      )}
    </FormSheet>
  );
}
