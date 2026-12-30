import { ArrowLeftRight, Mails, Plus, TriangleAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '@/app/context';
import { budgetSummary, templateBudget } from '@/domain/budget';
import { formatMonth, monthOf } from '@/domain/dates';
import { formatINR } from '@/domain/money';
import type { Envelope } from '@/domain/schema';
import { Button } from '@/ui/Button';
import { Card, EmptyState, MonthNav, Page } from '@/ui/layout';
import { ProgressBar, ProgressRing } from '@/ui/progress';
import { EnvelopeSheet } from './EnvelopeSheet';
import { MoveMoneySheet } from './MoveMoneySheet';
import { LEVEL_MESSAGE, LEVEL_TONE } from './presentation';

export function BudgetPage() {
  const { data, today, actions, confirm, notify } = useApp();
  const [month, setMonth] = useState(() => monthOf(today));
  const [sheet, setSheet] = useState<'new' | 'move' | Envelope | null>(null);
  const budget = data.budgets.find((b) => b.id === month);
  const summary = useMemo(
    () => budgetSummary(data.budgets, data.transactions, month, today),
    [data.budgets, data.transactions, month, today],
  );
  const previous = data.budgets
    .filter((b) => b.id < month)
    .reduce<(typeof data.budgets)[number] | null>((a, b) => (!a || b.id > a.id ? b : a), null);

  return (
    <Page title="Budget">
      <MonthNav month={month} onChange={setMonth} />
      {!budget || !summary ? (
        <EmptyState
          icon={Mails}
          title={`No budget for ${formatMonth(month)}`}
          action={
            <div className="grid w-full max-w-xs gap-2">
              {previous && (
                <Button onClick={() => void actions.saveBudget({ ...previous, id: month })}>
                  Copy {formatMonth(previous.id)}
                </Button>
              )}
              <Button
                variant={previous ? 'soft' : 'primary'}
                onClick={() => void actions.saveBudget(templateBudget(month))}
              >
                Start with the ₹20,000 template
              </Button>
            </div>
          }
        >
          Split your spending money into envelopes, then see what's left in each one.
        </EmptyState>
      ) : (
        <>
          <Card className="flex items-center gap-5">
            <ProgressRing
              label="Budget used"
              percent={summary.percent}
              tone={LEVEL_TONE[summary.level]}
              size={104}
            >
              {summary.percent}%
            </ProgressRing>
            <div className="min-w-0">
              <p className="text-sm text-muted">
                {summary.remaining >= 0 ? 'Left to spend' : 'Over budget by'}
              </p>
              <p className="font-round text-3xl font-bold">
                {formatINR(Math.abs(summary.remaining))}
              </p>
              <p className="text-sm text-muted">
                {formatINR(summary.spent)} spent of {formatINR(summary.available)}
              </p>
            </div>
          </Card>
          {summary.daysLeft > 0 && (
            <p className="rounded-card bg-sage-soft px-4 py-3 text-sm">
              {summary.remaining > 0 ? (
                <>
                  <strong>{formatINR(summary.dailyAllowance)} a day</strong> for the{' '}
                  {summary.daysLeft === 1 ? 'last day' : `${summary.daysLeft} days left`}.
                </>
              ) : (
                'There is no daily allowance left this month.'
              )}{' '}
              This is a plan, not cash. Home shows what's safe to spend.
            </p>
          )}

          {summary.envelopes.map(({ envelope, available, carriedIn, spent, ...status }) => {
            const warning = LEVEL_MESSAGE[status.level];
            return (
              <button
                key={envelope.id}
                type="button"
                onClick={() => setSheet(envelope)}
                className="block w-full rounded-card bg-surface p-4 text-left shadow-card transition active:scale-[0.99]"
              >
                <span className="flex items-baseline justify-between gap-3">
                  <span className="font-semibold">{envelope.name}</span>
                  <span className="font-semibold whitespace-nowrap tabular-nums">
                    {formatINR(Math.abs(status.remaining))}{' '}
                    {status.remaining >= 0 ? 'left' : 'over'}
                  </span>
                </span>
                <span className="my-2.5 block">
                  <ProgressBar
                    label={`${envelope.name} used`}
                    percent={status.percent}
                    tone={LEVEL_TONE[status.level]}
                  />
                </span>
                <span className="flex flex-wrap justify-between gap-x-3 text-xs text-muted">
                  <span>
                    {formatINR(spent)} of {formatINR(available)}
                    {carriedIn > 0 && `, including ${formatINR(carriedIn)} rolled over`}
                  </span>
                  {warning ? (
                    <span className="flex items-center gap-1 font-semibold text-ink">
                      <TriangleAlert size={13} aria-hidden /> {warning}
                    </span>
                  ) : (
                    <span>{status.percent}%</span>
                  )}
                </span>
              </button>
            );
          })}
          {summary.outside !== 0 && (
            <p className="px-2 text-sm text-muted">
              Another {formatINR(summary.outside)} was spent in categories no envelope covers, such
              as rent.
            </p>
          )}

          <div className="grid grid-cols-2 gap-3">
            <Button variant="soft" onClick={() => setSheet('new')}>
              <Plus size={18} aria-hidden /> Envelope
            </Button>
            <Button
              variant="soft"
              disabled={budget.envelopes.length < 2}
              onClick={() => setSheet('move')}
            >
              <ArrowLeftRight size={18} aria-hidden /> Move money
            </Button>
          </div>
          <button
            type="button"
            className="mx-auto block min-h-11 px-4 text-sm text-muted"
            onClick={async () => {
              const confirmed = await confirm({
                title: `Delete the ${formatMonth(month)} budget?`,
                message: 'Only the budget is removed. Your transactions stay.',
                confirmLabel: 'Delete budget',
              });
              if (!confirmed) return;
              await actions.deleteBudget(month);
              notify('Budget deleted');
            }}
          >
            Delete this month's budget
          </button>
          {sheet === 'move' && <MoveMoneySheet budget={budget} onClose={() => setSheet(null)} />}
          {sheet && sheet !== 'move' && (
            <EnvelopeSheet
              budget={budget}
              envelope={sheet === 'new' ? null : sheet}
              onClose={() => setSheet(null)}
            />
          )}
        </>
      )}
    </Page>
  );
}
