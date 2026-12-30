import { useState } from 'react';
import { useApp } from '@/app/context';
import { toAmountInput } from '@/domain/money';
import type { Goal } from '@/domain/schema';
import { newId } from '@/lib/id';
import { Button } from '@/ui/Button';
import {
  DateField,
  FormError,
  MoneyField,
  requireAmount,
  requireDate,
  requireDay,
  requireText,
  TextField,
} from '@/ui/form';
import { FormSheet } from '@/ui/Sheet';
import type { GoalTemplate } from './templates';

const text = (amount: number | null | undefined) => (amount ? toAmountInput(amount) : '');

export function GoalSheet({
  goal,
  template,
  onClose,
}: {
  goal: Goal | null;
  template: GoalTemplate;
  onClose: () => void;
}) {
  const { actions, confirm, notify } = useApp();
  const start = goal ?? template;
  const [name, setName] = useState(
    goal?.name ?? (template.template === 'custom' ? '' : template.name),
  );
  const [target, setTarget] = useState(text(start.target));
  const [milestone, setMilestone] = useState(text(start.milestone));
  const [monthly, setMonthly] = useState(text(start.monthlyContribution));
  const [day, setDay] = useState(goal?.contributionDay ? String(goal.contributionDay) : '');
  const [targetDate, setTargetDate] = useState(goal?.targetDate ?? '');
  const [initial, setInitial] = useState(text(goal?.initialSaved));

  return (
    <FormSheet
      title={goal ? 'Edit goal' : 'New goal'}
      onClose={onClose}
      onSubmit={async () => {
        const optional = (value: string, label: string) =>
          value.trim() ? requireAmount(value, label) : null;
        const next: Goal = {
          id: goal?.id ?? newId(),
          name: requireText(name, 'a name'),
          template: goal?.template ?? template.template,
          target: optional(target, 'a target'),
          milestone: optional(milestone, 'a milestone'),
          monthlyContribution: optional(monthly, 'a monthly amount') ?? 0,
          contributionDay: day.trim() ? requireDay(day, 'Contribution day') : null,
          targetDate: targetDate ? requireDate(targetDate, 'a target date') : null,
          initialSaved: initial.trim()
            ? requireAmount(initial, 'the amount saved', { allowZero: true })
            : 0,
        };
        if (next.target === null && next.monthlyContribution === 0) {
          throw new FormError('Set a target, a monthly amount, or both.');
        }
        if (next.milestone && next.target && next.milestone > next.target) {
          throw new FormError('The milestone cannot be more than the target.');
        }
        await actions.saveGoal(next);
        notify('Goal saved');
      }}
    >
      <TextField label="Name" value={name} onChange={setName} />
      <MoneyField label="Target (optional)" value={target} onChange={setTarget} />
      <MoneyField label="First milestone (optional)" value={milestone} onChange={setMilestone} />
      <DateField label="Target date (optional)" value={targetDate} onChange={setTargetDate} />
      <MoneyField
        label={start.template === 'investment' ? 'Monthly SIP' : 'Monthly contribution'}
        value={monthly}
        onChange={setMonthly}
      />
      <TextField
        label="Contribution day (optional)"
        inputMode="numeric"
        placeholder="1–31"
        value={day}
        onChange={setDay}
        hint="Shown on your calendar. Nothing is moved automatically."
      />
      <MoneyField
        label="Already saved"
        value={initial}
        onChange={setInitial}
        hint="Counts towards this goal's progress. It doesn't change any account balance."
      />
      {goal && (
        <Button
          variant="danger"
          className="w-full"
          onClick={async () => {
            const confirmed = await confirm({
              title: `Delete ${goal.name}?`,
              message:
                'Money set aside for it becomes free to spend again. Money already moved to savings stays there.',
              confirmLabel: 'Delete goal',
            });
            if (!confirmed) return;
            await actions.deleteGoal(goal.id);
            onClose();
          }}
        >
          Delete goal
        </Button>
      )}
    </FormSheet>
  );
}
