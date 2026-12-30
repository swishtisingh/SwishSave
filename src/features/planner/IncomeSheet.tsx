import { useState } from 'react';
import { useApp } from '@/app/context';
import { isSpendable } from '@/domain/ledger';
import { toAmountInput } from '@/domain/money';
import type { Frequency, IncomeSource } from '@/domain/schema';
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
import { FREQUENCIES } from '../bills/presentation';

export const INCOME_TYPES: { value: IncomeSource['type']; label: string }[] = [
  { value: 'salary', label: 'Salary' },
  { value: 'recurring', label: 'Other recurring income' },
  { value: 'bonus', label: 'Bonus' },
  { value: 'refund', label: 'Expected refund' },
  { value: 'friend_repayment', label: 'Repayment from a friend' },
];
const ONE_TIME: IncomeSource['type'][] = ['bonus', 'refund', 'friend_repayment'];

export function IncomeSheet({
  source,
  onClose,
}: {
  source: IncomeSource | null;
  onClose: () => void;
}) {
  const { data, today, actions, confirm, notify } = useApp();
  const accounts = data.accounts.filter((a) => isSpendable(a) && !a.archived);
  const held = data.accounts.filter((a) => a.kind === 'held' && !a.archived);
  const [name, setName] = useState(source?.name ?? 'Salary');
  const [type, setType] = useState<IncomeSource['type']>(source?.type ?? 'salary');
  const [amount, setAmount] = useState(source ? toAmountInput(source.amount) : '');
  const [frequency, setFrequency] = useState<Frequency>(source?.frequency ?? 'monthly');
  const [startDate, setStartDate] = useState(source?.startDate ?? today);
  const [accountId, setAccountId] = useState(source?.accountId ?? accounts[0]?.id ?? '');
  const [heldAccountId, setHeldAccountId] = useState(source?.heldAccountId ?? '');
  const isReturn = type === 'refund' || type === 'friend_repayment';

  return (
    <FormSheet
      title={source ? 'Edit expected income' : 'New expected income'}
      onClose={onClose}
      onSubmit={async () => {
        if (!accountId) throw new FormError('Add a bank account first.');
        await actions.saveIncomeSource({
          id: source?.id ?? newId(),
          name: requireText(name, 'a name'),
          type,
          amount: requireAmount(amount),
          frequency,
          startDate: requireDate(startDate, 'the expected date'),
          endDate: source?.endDate ?? null,
          accountId,
          heldAccountId: isReturn && heldAccountId ? heldAccountId : null,
        });
        notify('Expected income saved');
      }}
    >
      <SelectField
        label="Type"
        value={type}
        onChange={(next) => {
          setType(next);
          setFrequency(ONE_TIME.includes(next) ? 'once' : 'monthly');
          if (INCOME_TYPES.some((t) => t.label === name) || !name) {
            setName(INCOME_TYPES.find((t) => t.value === next)!.label);
          }
        }}
        options={INCOME_TYPES}
        hint={
          isReturn ? 'This is your own money coming back, so it never counts as income.' : undefined
        }
      />
      <TextField label="Name" value={name} onChange={setName} />
      <MoneyField
        label="Expected amount"
        value={amount}
        onChange={setAmount}
        hint="If the real amount differs, change it when the money arrives."
      />
      <SelectField
        label="Repeats"
        value={frequency}
        onChange={setFrequency}
        options={FREQUENCIES}
      />
      <DateField
        label={frequency === 'once' ? 'Expected on' : 'Next expected on'}
        value={startDate}
        onChange={setStartDate}
      />
      <SelectField
        label="Paid into"
        value={accountId}
        onChange={setAccountId}
        options={accounts.map((a) => ({ value: a.id, label: a.name }))}
      />
      {isReturn && held.length > 0 && (
        <SelectField
          label="Returned from"
          value={heldAccountId}
          onChange={setHeldAccountId}
          options={[
            { value: '', label: 'Not tracked in SwishSave' },
            ...held.map((a) => ({ value: a.id, label: a.name })),
          ]}
          hint="Choose the deposit or loan this money comes back from, to lower its balance."
        />
      )}
      {source && (
        <Button
          variant="danger"
          className="w-full"
          onClick={async () => {
            const confirmed = await confirm({
              title: `Delete ${source.name}?`,
              message:
                'It will no longer be expected. Money already received stays in your history.',
              confirmLabel: 'Delete',
            });
            if (!confirmed) return;
            await actions.deleteIncomeSource(source.id);
            onClose();
          }}
        >
          Delete
        </Button>
      )}
    </FormSheet>
  );
}
