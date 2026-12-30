import { useState } from 'react';
import { useApp } from '@/app/context';
import { CATEGORIES } from '@/domain/categories';
import { toAmountInput } from '@/domain/money';
import type { Budget, Envelope } from '@/domain/schema';
import { newId } from '@/lib/id';
import { Button } from '@/ui/Button';
import { Chip, MoneyField, requireAmount, requireText, TextField, Toggle } from '@/ui/form';
import { FormSheet } from '@/ui/Sheet';

export function EnvelopeSheet({
  budget,
  envelope,
  onClose,
}: {
  budget: Budget;
  envelope: Envelope | null;
  onClose: () => void;
}) {
  const { actions, confirm, notify } = useApp();
  const [name, setName] = useState(envelope?.name ?? '');
  const [allocation, setAllocation] = useState(envelope ? toAmountInput(envelope.allocation) : '');
  const [categoryIds, setCategoryIds] = useState(envelope?.categoryIds ?? []);
  const [rollover, setRollover] = useState(envelope?.rollover ?? false);
  const others = budget.envelopes.filter((e) => e.id !== envelope?.id);
  const ownerOf = (id: string) => others.find((e) => e.categoryIds.some((c) => c === id));

  return (
    <FormSheet
      title={envelope ? 'Edit envelope' : 'New envelope'}
      onClose={onClose}
      onSubmit={async () => {
        const next: Envelope = {
          id: envelope?.id ?? newId(),
          name: requireText(name, 'a name'),
          allocation: requireAmount(allocation, 'an allocation', { allowZero: true }),
          categoryIds,
          rollover,
        };
        // A category belongs to one envelope, so spending is never counted in two.
        const rest = budget.envelopes.map((e) =>
          e.id === next.id
            ? next
            : { ...e, categoryIds: e.categoryIds.filter((id) => !categoryIds.includes(id)) },
        );
        await actions.saveBudget({ ...budget, envelopes: envelope ? rest : [...rest, next] });
        notify('Envelope saved');
      }}
    >
      <TextField label="Name" value={name} onChange={setName} />
      <MoneyField
        label="Monthly allocation"
        value={allocation}
        onChange={setAllocation}
        hint="Changing this changes your total budget. Use Move money to keep the total the same."
      />
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Spending it covers</legend>
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map(({ id, name: label }) => {
            const selected = categoryIds.includes(id);
            const owner = selected ? undefined : ownerOf(id);
            return (
              <Chip
                key={id}
                selected={selected}
                onClick={() =>
                  setCategoryIds((ids) =>
                    selected ? ids.filter((other) => other !== id) : [...ids, id],
                  )
                }
              >
                {label}
                {owner && <span className="text-muted"> (in {owner.name})</span>}
              </Chip>
            );
          })}
        </div>
      </fieldset>
      <Toggle
        label="Roll over what's left"
        hint="Unspent money is added to next month's envelope."
        checked={rollover}
        onChange={setRollover}
      />
      {envelope && (
        <Button
          variant="danger"
          className="w-full"
          onClick={async () => {
            const confirmed = await confirm({
              title: `Delete ${envelope.name}?`,
              message:
                'Its spending will show as outside your budget. No transactions are deleted.',
              confirmLabel: 'Delete envelope',
            });
            if (!confirmed) return;
            await actions.saveBudget({ ...budget, envelopes: others });
            onClose();
          }}
        >
          Delete envelope
        </Button>
      )}
    </FormSheet>
  );
}
