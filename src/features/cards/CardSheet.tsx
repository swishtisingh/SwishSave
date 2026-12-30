import { useState } from 'react';
import { useApp } from '@/app/context';
import { outstandingAsOf } from '@/domain/cards';
import { hasHistory } from '@/domain/ledger';
import { toAmountInput } from '@/domain/money';
import type { CardAccount } from '@/domain/schema';
import { newId, nowISO } from '@/lib/id';
import { Button } from '@/ui/Button';
import {
  FormError,
  MoneyField,
  requireAmount,
  requireDay,
  requireText,
  SelectField,
  TextField,
  Toggle,
} from '@/ui/form';
import { FormSheet } from '@/ui/Sheet';
import { DEFAULT_RATE_BPS, NETWORKS, parseRate } from './presentation';

export function CardSheet({ card, onClose }: { card: CardAccount | null; onClose: () => void }) {
  const { data, today, actions, confirm, notify } = useApp();
  const [name, setName] = useState(card?.name ?? '');
  const [bank, setBank] = useState(card?.bank ?? '');
  const [network, setNetwork] = useState<CardAccount['network']>(card?.network ?? 'visa');
  const [limit, setLimit] = useState(card ? toAmountInput(card.creditLimit) : '');
  const [billingDay, setBillingDay] = useState(String(card?.billingDay ?? ''));
  const [dueDay, setDueDay] = useState(String(card?.dueDay ?? ''));
  const [owed, setOwed] = useState('');
  const [rate, setRate] = useState(((card?.monthlyRateBps ?? DEFAULT_RATE_BPS) / 100).toFixed(2));
  const [verified, setVerified] = useState(card?.rateVerified ?? false);

  const remove = async (target: CardAccount) => {
    const used = hasHistory(data, target.id);
    if (used && outstandingAsOf(data.transactions, target.id, today) !== 0) {
      notify('Settle this card to ₹0 before removing it');
      return;
    }
    const confirmed = await confirm({
      title: `Remove ${target.name}?`,
      message: used
        ? 'The card will be hidden. Its history stays in your reports.'
        : 'This card has no activity, so it will be deleted.',
      confirmLabel: 'Remove card',
    });
    if (!confirmed) return;
    await actions.removeAccount(target);
    onClose();
  };

  return (
    <FormSheet
      title={card ? 'Edit card' : 'New card'}
      onClose={onClose}
      onSubmit={async () => {
        const monthlyRateBps = parseRate(rate);
        if (monthlyRateBps === null) {
          throw new FormError('Enter the monthly rate as a percentage up to 20, such as 3.75.');
        }
        const next: CardAccount = {
          id: card?.id ?? newId(),
          kind: 'card',
          name: requireText(name, 'a card name'),
          bank: bank.trim(),
          network,
          creditLimit: limit ? requireAmount(limit, 'a credit limit', { allowZero: true }) : 0,
          billingDay: requireDay(billingDay, 'Billing date'),
          dueDay: requireDay(dueDay, 'Payment due date'),
          monthlyRateBps,
          rateVerified: verified,
          archived: card?.archived ?? false,
          createdAt: card?.createdAt ?? nowISO(),
        };
        if (card) await actions.saveAccount(next);
        else {
          const opening = owed
            ? requireAmount(owed, 'the outstanding amount', { allowZero: true })
            : 0;
          await actions.addAccount(next, -opening, today);
        }
        notify('Card saved');
      }}
    >
      <TextField
        label="Card name"
        placeholder="Everyday card"
        value={name}
        onChange={setName}
        hint="A nickname is enough. Never enter your card number, CVV or PIN."
      />
      <div className="grid grid-cols-2 gap-3">
        <TextField label="Bank" value={bank} onChange={setBank} />
        <SelectField label="Network" value={network} onChange={setNetwork} options={NETWORKS} />
      </div>
      <MoneyField label="Credit limit" value={limit} onChange={setLimit} />
      <div className="grid grid-cols-2 gap-3">
        <TextField
          label="Billing day"
          inputMode="numeric"
          placeholder="1–31"
          value={billingDay}
          onChange={setBillingDay}
        />
        <TextField
          label="Payment due day"
          inputMode="numeric"
          placeholder="1–31"
          value={dueDay}
          onChange={setDueDay}
        />
      </div>
      {!card && (
        <MoneyField
          label="Currently outstanding"
          value={owed}
          onChange={setOwed}
          hint="Everything you owe today, including purchases not yet billed."
        />
      )}
      <TextField
        label="Interest rate per month (%)"
        inputMode="decimal"
        value={rate}
        onChange={(value) => {
          setRate(value);
          setVerified(false);
        }}
        hint="3.75% is only a starting value. Your own statement lists the real rate."
      />
      <Toggle
        label="I've checked this rate on my statement"
        checked={verified}
        onChange={setVerified}
      />
      {card && (
        <Button variant="danger" className="w-full" onClick={() => void remove(card)}>
          Remove card
        </Button>
      )}
    </FormSheet>
  );
}
