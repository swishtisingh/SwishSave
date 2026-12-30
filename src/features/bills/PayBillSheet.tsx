import { useState } from 'react';
import { useApp } from '@/app/context';
import type { Bill } from '@/domain/bills';
import { isCard, isSpendable } from '@/domain/ledger';
import { formatINR, toAmountInput } from '@/domain/money';
import {
  DateField,
  FormError,
  MoneyField,
  requireAmount,
  requireDate,
  SelectField,
} from '@/ui/form';
import { FormSheet } from '@/ui/Sheet';
import { methodLabel, methodsFor } from '../transactions/presentation';

export function PayBillSheet({ bill, onClose }: { bill: Bill; onClose: () => void }) {
  const { data, today, actions, notify } = useApp();
  const isStatement = bill.source === 'statement';
  const accounts = data.accounts.filter(
    (a) => !a.archived && (isSpendable(a) || (!isStatement && isCard(a))),
  );
  const [amount, setAmount] = useState(toAmountInput(bill.remaining));
  const [date, setDate] = useState(today);
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '');
  const account = accounts.find((a) => a.id === accountId);
  const [method, setMethod] = useState(methodsFor(account)[0]!);

  return (
    <FormSheet
      title={`Pay ${bill.name}`}
      onClose={onClose}
      onSubmit={async () => {
        const paise = requireAmount(amount);
        const paidOn = requireDate(date);
        if (paidOn > today) throw new FormError('Record the payment once it has been made.');
        if (!accountId) throw new FormError('Choose the account you paid from.');
        await actions.payBill(bill, { amount: paise, date: paidOn, accountId, method });
        notify('Payment recorded');
      }}
    >
      <p className="text-sm text-muted">
        This records a payment you've already made. SwishSave can't move money.
      </p>
      <MoneyField
        label="Amount paid"
        value={amount}
        onChange={setAmount}
        hint={
          isStatement && bill.minimumDue !== null
            ? `Statement due ${formatINR(bill.remaining)}. Minimum due ${formatINR(bill.minimumDue)}. Paying only the minimum means interest on the rest.`
            : 'A smaller amount is kept as a part payment.'
        }
      />
      <SelectField
        label="Paid from"
        value={accountId}
        onChange={(id) => {
          setAccountId(id);
          setMethod(methodsFor(accounts.find((a) => a.id === id))[0]!);
        }}
        options={accounts.map((a) => ({ value: a.id, label: a.name }))}
      />
      {!isStatement && methodsFor(account).length > 1 && (
        <SelectField
          label="Payment method"
          value={method}
          onChange={setMethod}
          options={methodsFor(account).map((value) => ({ value, label: methodLabel(value) }))}
        />
      )}
      <DateField label="Paid on" max={today} value={date} onChange={setDate} />
    </FormSheet>
  );
}
