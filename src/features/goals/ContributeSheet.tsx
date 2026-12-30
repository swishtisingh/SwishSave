import { useState } from 'react';
import { useApp } from '@/app/context';
import type { GoalProgress } from '@/domain/goals';
import { balancesAsOf, isCard, isSpendable } from '@/domain/ledger';
import { formatINR, toAmountInput } from '@/domain/money';
import { FormError, MoneyField, requireAmount, Segmented, SelectField } from '@/ui/form';
import { Notice } from '@/ui/layout';
import { FormSheet } from '@/ui/Sheet';

type Mode = 'earmark' | 'transfer';

/** Adds to or takes from a goal, either in place or by moving money between accounts. */
export function ContributeSheet({
  progress,
  direction,
  onClose,
}: {
  progress: GoalProgress;
  direction: 'add' | 'withdraw';
  onClose: () => void;
}) {
  const { goal, earmarked } = progress;
  const { data, today, actions, notify } = useApp();
  const adding = direction === 'add';
  const assets = data.accounts.filter((a) => !isCard(a) && !a.archived && a.kind !== 'held');
  const spending = assets.filter(isSpendable);
  const saving = assets.filter((a) => !isSpendable(a));
  const preferred =
    saving.find((a) => a.kind === (goal.template === 'investment' ? 'investment' : 'savings')) ??
    saving[0];
  const [mode, setMode] = useState<Mode>(
    adding ? (preferred ? 'transfer' : 'earmark') : earmarked > 0 ? 'earmark' : 'transfer',
  );
  const [amount, setAmount] = useState(
    adding && goal.monthlyContribution > progress.thisMonth
      ? toAmountInput(goal.monthlyContribution - Math.max(0, progress.thisMonth))
      : '',
  );
  // When adding, money can also come from another savings account (say, into a SIP).
  const fromOptions = adding ? assets : saving;
  const toOptions = adding ? saving : spending;
  const [fromId, setFromId] = useState((adding ? spending[0] : preferred)?.id ?? '');
  const [toId, setToId] = useState((adding ? preferred : spending[0])?.id ?? '');
  const balances = balancesAsOf(data.transactions, today);
  const option = (a: (typeof assets)[number]) => ({
    value: a.id,
    label: `${a.name} (${formatINR(balances.get(a.id) ?? 0)})`,
  });

  return (
    <FormSheet
      title={adding ? `Add to ${goal.name}` : `Take from ${goal.name}`}
      onClose={onClose}
      onSubmit={async () => {
        const paise = requireAmount(amount);
        if (mode === 'earmark') {
          if (!adding && paise > earmarked) {
            throw new FormError(`Only ${formatINR(earmarked)} is set aside in your bank.`);
          }
          await actions.earmark(goal, paise, adding ? 'add' : 'release', today);
        } else {
          if (!fromId || !toId) {
            throw new FormError('Add a savings or investment account first, from the More tab.');
          }
          if (fromId === toId) throw new FormError('Choose two different accounts.');
          if (!adding && paise > progress.saved) {
            throw new FormError(`Only ${formatINR(progress.saved)} is saved for this goal.`);
          }
          await actions.transferForGoal(
            goal,
            { amount: paise, date: today, fromAccountId: fromId, toAccountId: toId },
            adding,
          );
        }
        notify('Goal updated');
      }}
    >
      <Segmented
        label="How"
        value={mode}
        onChange={setMode}
        options={
          adding
            ? [
                { value: 'transfer', label: 'Moved to savings' },
                { value: 'earmark', label: 'Set aside in bank' },
              ]
            : [
                { value: 'transfer', label: 'Moved from savings' },
                { value: 'earmark', label: 'Release in bank' },
              ]
        }
      />
      <MoneyField label="Amount" value={amount} onChange={setAmount} />
      {mode === 'transfer' ? (
        <>
          <SelectField
            label="From"
            value={fromId}
            onChange={setFromId}
            options={fromOptions.map(option)}
          />
          <SelectField label="To" value={toId} onChange={setToId} options={toOptions.map(option)} />
          <p className="text-sm text-muted">
            Record this after making the transfer in your bank or investment app.
          </p>
          {adding && earmarked > 0 && (
            <Notice>
              The {formatINR(earmarked)} already set aside for this goal is used first, so nothing
              is counted twice.
            </Notice>
          )}
        </>
      ) : (
        <p className="text-sm text-muted">
          {adding
            ? 'The money stays in your bank account but is no longer safe to spend.'
            : `Frees up money that's set aside in your bank. ${formatINR(earmarked)} is available.`}
        </p>
      )}
    </FormSheet>
  );
}
