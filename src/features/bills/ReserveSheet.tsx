import { useState } from 'react';
import { useApp } from '@/app/context';
import type { Bill } from '@/domain/bills';
import { formatINR, toAmountInput } from '@/domain/money';
import { Chip, FormError, MoneyField, requireAmount } from '@/ui/form';
import { FormSheet } from '@/ui/Sheet';

export function ReserveSheet({ bill, onClose }: { bill: Bill; onClose: () => void }) {
  const { actions, notify } = useApp();
  const [amount, setAmount] = useState(toAmountInput(bill.reserved || bill.remaining));
  return (
    <FormSheet
      title="Set money aside"
      onClose={onClose}
      onSubmit={async () => {
        const paise = requireAmount(amount, 'an amount', { allowZero: true });
        if (paise > bill.remaining) {
          throw new FormError(`Only ${formatINR(bill.remaining)} is due on this bill.`);
        }
        await actions.setReserved(bill, paise);
        notify(paise ? `${formatINR(paise)} set aside` : 'Reservation removed');
      }}
    >
      <p className="text-sm text-muted">
        The money stays in your account, but is no longer counted as safe to spend.
      </p>
      <MoneyField label={`Set aside for ${bill.name}`} value={amount} onChange={setAmount} />
      <div className="flex flex-wrap gap-2">
        <Chip selected={false} onClick={() => setAmount(toAmountInput(bill.remaining))}>
          Full amount
        </Chip>
        <Chip selected={false} onClick={() => setAmount('0')}>
          Nothing
        </Chip>
      </div>
    </FormSheet>
  );
}
