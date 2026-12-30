import { useState } from 'react';
import { useApp } from '@/app/context';
import { dueDateFor, lastBillingDate, openingDate, outstandingAsOf } from '@/domain/cards';
import { isISODate } from '@/domain/dates';
import { formatINR, toAmountInput } from '@/domain/money';
import type { CardAccount, Statement } from '@/domain/schema';
import { newId } from '@/lib/id';
import { Button } from '@/ui/Button';
import { DateField, FormError, MoneyField, requireAmount, requireDate } from '@/ui/form';
import { FormSheet } from '@/ui/Sheet';

export function StatementSheet({
  card,
  statement,
  onClose,
}: {
  card: CardAccount;
  statement: Statement | null;
  onClose: () => void;
}) {
  const { data, today, actions, confirm, notify } = useApp();
  const recordedOn = (date: string) =>
    Math.max(0, outstandingAsOf(data.transactions, card.id, date));
  const opened = openingDate(data.transactions, card.id);
  const isEarlier = (on: string) => opened !== null && on < opened;
  // Nothing useful to suggest for a statement older than the card's opening balance.
  const suggested = (on: string) => (isEarlier(on) ? '' : toAmountInput(recordedOn(on)));
  const [date, setDate] = useState(statement?.statementDate ?? lastBillingDate(card, today));
  const [dueDate, setDueDate] = useState(statement?.dueDate ?? dueDateFor(card, date));
  const [amount, setAmount] = useState(
    statement ? toAmountInput(statement.amount) : suggested(date),
  );
  const [minimum, setMinimum] = useState(statement ? toAmountInput(statement.minimumDue) : '');

  return (
    <FormSheet
      title={statement ? 'Edit statement' : 'New statement'}
      onClose={onClose}
      onSubmit={async () => {
        const next: Statement = {
          id: statement?.id ?? newId(),
          cardId: card.id,
          statementDate: requireDate(date, 'the statement date'),
          dueDate: requireDate(dueDate, 'the due date'),
          amount: requireAmount(amount, 'the statement amount', { allowZero: true }),
          minimumDue: requireAmount(minimum, 'the minimum due', { allowZero: true }),
        };
        if (next.statementDate > today) throw new FormError("This statement isn't out yet.");
        if (next.dueDate < next.statementDate) {
          throw new FormError('The due date must be after the statement date.');
        }
        if (next.minimumDue > next.amount) {
          throw new FormError('The minimum due cannot be more than the statement amount.');
        }
        const clash = data.statements.some(
          (s) => s.cardId === card.id && s.id !== next.id && s.statementDate === next.statementDate,
        );
        if (clash) throw new FormError('You already have a statement for that date.');
        await actions.saveStatement(next, today);
        notify('Statement saved');
      }}
    >
      <p className="text-sm text-muted">Copy these from the statement your bank sent you.</p>
      <DateField
        label="Statement date"
        max={today}
        value={date}
        onChange={(value) => {
          setDate(value);
          if (!statement && isISODate(value)) {
            setDueDate(dueDateFor(card, value));
            setAmount(suggested(value));
          }
        }}
      />
      <DateField label="Payment due date" value={dueDate} onChange={setDueDate} />
      <MoneyField
        label="Statement amount"
        value={amount}
        onChange={setAmount}
        hint={
          !isISODate(date)
            ? undefined
            : isEarlier(date)
              ? "This is already part of the outstanding amount you entered when you added the card, so your total won't change."
              : `Your entries here add up to ${formatINR(recordedOn(date))} on that date.`
        }
      />
      <MoneyField label="Minimum amount due" value={minimum} onChange={setMinimum} />
      {statement && (
        <Button
          variant="danger"
          className="w-full"
          onClick={async () => {
            const confirmed = await confirm({
              title: 'Delete this statement?',
              message: 'Purchases and payments are kept. Only the statement record is removed.',
              confirmLabel: 'Delete statement',
            });
            if (!confirmed) return;
            await actions.deleteStatement(statement.id);
            onClose();
          }}
        >
          Delete statement
        </Button>
      )}
    </FormSheet>
  );
}
