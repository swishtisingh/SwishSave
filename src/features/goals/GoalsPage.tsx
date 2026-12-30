import { Flag, Pencil } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '@/app/context';
import { formatFullDate } from '@/domain/dates';
import { goalProgress, type GoalProgress } from '@/domain/goals';
import { formatINR, percentOf } from '@/domain/money';
import type { Goal } from '@/domain/schema';
import { Button, IconButton } from '@/ui/Button';
import { Badge, Card, Page, Row, SectionTitle } from '@/ui/layout';
import { ProgressBar, ProgressRing } from '@/ui/progress';
import { ContributeSheet } from './ContributeSheet';
import { GoalSheet } from './GoalSheet';
import { GOAL_TEMPLATES, goalTemplate, type GoalTemplate } from './templates';

function GoalCard({
  progress,
  onEdit,
  onMove,
}: {
  progress: GoalProgress;
  onEdit: () => void;
  onMove: (direction: 'add' | 'withdraw') => void;
}) {
  const { goal, saved, percent, remaining, thisMonth, requiredMonthly } = progress;
  const Icon = goalTemplate(goal.template).icon;
  const monthly = goal.monthlyContribution;
  return (
    <Card>
      <div className="flex items-center gap-4">
        <ProgressRing
          label={percent === null ? 'This month' : 'Progress'}
          percent={percent ?? Math.min(100, percentOf(Math.max(0, thisMonth), monthly))}
          size={84}
        >
          {percent === null ? (
            <Icon size={24} aria-hidden className="text-primary" />
          ) : (
            `${percent}%`
          )}
        </ProgressRing>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">{goal.name}</h2>
          <p className="font-round text-2xl font-bold">{formatINR(saved)}</p>
          <p className="text-sm text-muted">
            {goal.target ? `of ${formatINR(goal.target)}` : 'saved so far'}
          </p>
        </div>
        <IconButton label={`Edit ${goal.name}`} onClick={onEdit} className="self-start">
          <Pencil size={18} />
        </IconButton>
      </div>
      <dl className="my-3 text-sm">
        {goal.milestone && (
          <div className="mb-1">
            <Badge tone={progress.milestoneReached ? 'good' : 'neutral'}>
              <Flag size={12} aria-hidden />
              {progress.milestoneReached
                ? `${formatINR(goal.milestone)} milestone reached`
                : `${formatINR(goal.milestone - saved)} to the ${formatINR(goal.milestone)} milestone`}
            </Badge>
          </div>
        )}
        {remaining !== null && <Row label="Remaining" value={formatINR(remaining)} />}
        {progress.earmarked > 0 && (
          <Row label="Of which still in your bank" value={formatINR(progress.earmarked)} />
        )}
        {goal.targetDate && (
          <Row
            label="Target date"
            hint={
              requiredMonthly
                ? `Needs about ${formatINR(Math.ceil(requiredMonthly / 100) * 100)} a month`
                : undefined
            }
            value={formatFullDate(goal.targetDate)}
          />
        )}
        {monthly > 0 && (
          <>
            <Row label="This month" value={`${formatINR(thisMonth)} of ${formatINR(monthly)}`} />
            <ProgressBar
              label="This month's contribution"
              percent={percentOf(Math.max(0, thisMonth), monthly)}
            />
          </>
        )}
      </dl>
      <div className="grid grid-cols-2 gap-2">
        <Button size="sm" variant="plain" disabled={saved <= 0} onClick={() => onMove('withdraw')}>
          Take out
        </Button>
        <Button size="sm" onClick={() => onMove('add')}>
          Add money
        </Button>
      </div>
    </Card>
  );
}

type Open =
  | { type: 'goal'; goal: Goal | null; template: GoalTemplate }
  | { type: 'move'; goalId: string; direction: 'add' | 'withdraw' };

export function GoalsPage() {
  const { data, today } = useApp();
  const [open, setOpen] = useState<Open | null>(null);
  const goals = data.goals.map((goal) =>
    goalProgress(goal, data.transactions, data.accounts, today),
  );
  const moving = open?.type === 'move' && goals.find((g) => g.goal.id === open.goalId);
  const unused = GOAL_TEMPLATES.filter(
    (t) => t.template === 'custom' || !data.goals.some((g) => g.template === t.template),
  );
  return (
    <Page title="Savings goals" back="/more">
      {goals.map((progress) => (
        <GoalCard
          key={progress.goal.id}
          progress={progress}
          onEdit={() =>
            setOpen({
              type: 'goal',
              goal: progress.goal,
              template: goalTemplate(progress.goal.template),
            })
          }
          onMove={(direction) => setOpen({ type: 'move', goalId: progress.goal.id, direction })}
        />
      ))}
      <section>
        <SectionTitle>
          {goals.length ? 'Add another goal' : 'What are you saving for?'}
        </SectionTitle>
        <div className="grid gap-3 sm:grid-cols-2">
          {unused.map((template) => {
            const Icon = template.icon;
            return (
              <button
                key={template.template}
                type="button"
                onClick={() => setOpen({ type: 'goal', goal: null, template })}
                className="flex min-h-18 items-center gap-4 rounded-card bg-surface p-4 text-left shadow-card transition active:scale-[0.98]"
              >
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-gold-soft text-gold">
                  <Icon size={20} aria-hidden />
                </span>
                <span>
                  <span className="block font-medium">{template.name}</span>
                  <span className="text-xs text-muted">{template.hint}</span>
                </span>
              </button>
            );
          })}
        </div>
      </section>
      {open?.type === 'goal' && (
        <GoalSheet goal={open.goal} template={open.template} onClose={() => setOpen(null)} />
      )}
      {open?.type === 'move' && moving && (
        <ContributeSheet
          progress={moving}
          direction={open.direction}
          onClose={() => setOpen(null)}
        />
      )}
    </Page>
  );
}
