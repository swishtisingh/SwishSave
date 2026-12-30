import { useMemo, useState } from 'react';
import { useApp } from '@/app/context';
import { budgetSummary } from '@/domain/budget';
import { categoryName } from '@/domain/categories';
import { addMonthsToKey, formatMonth, formatMonthShort, monthOf } from '@/domain/dates';
import { goalProgress } from '@/domain/goals';
import { formatINR, percentOf } from '@/domain/money';
import { trailingReports } from '@/domain/reports';
import { BarList, TrendChart } from '@/ui/charts';
import { Card, MonthNav, Page, Row, SectionTitle } from '@/ui/layout';
import { ProgressBar } from '@/ui/progress';
import { LEVEL_TONE } from '../budget/presentation';

const MONTHS = 6;

export default function ReportsPage() {
  const { data, today } = useApp();
  const [month, setMonth] = useState(() => monthOf(today));
  // The chart window stays put while you pick months inside it.
  const [windowEnd, setWindowEnd] = useState(month);
  const trend = useMemo(
    () => trailingReports(data, windowEnd, MONTHS, today),
    [data, windowEnd, today],
  );
  const go = (next: string) => {
    setMonth(next);
    if (next > windowEnd || next < addMonthsToKey(windowEnd, 2 - MONTHS)) setWindowEnd(next);
  };

  const [previous, report] = useMemo(
    () =>
      trailingReports(data, month, 2, today) as [(typeof trend)[number], (typeof trend)[number]],
    [data, month, today],
  );
  const budget = budgetSummary(data.budgets, data.transactions, month, today);
  const goals = data.goals
    .map((goal) => goalProgress(goal, data.transactions, data.accounts, today))
    .filter((g) => g.percent !== null);
  const change = report.expenses - previous.expenses;

  return (
    <Page title="Reports" back="/more">
      <MonthNav month={month} onChange={go} />
      <Card>
        <SectionTitle>{formatMonth(month)}</SectionTitle>
        <dl>
          <Row label="Income received" value={formatINR(report.income)} />
          <Row label="Total spending" value={formatINR(report.expenses)} />
          {previous.expenses > 0 && (
            <p className="pb-1 text-right text-xs text-muted">
              {change === 0
                ? 'Same as'
                : `${formatINR(Math.abs(change))} (${percentOf(Math.abs(change), previous.expenses)}%) ${change > 0 ? 'more' : 'less'} than`}{' '}
              {formatMonthShort(previous.month)}
            </p>
          )}
          <div className="my-2 border-t border-line" />
          <p className="py-1 text-xs font-medium text-muted">
            Moved, not spent. None of this is included in spending.
          </p>
          <Row label="Card repayments" value={formatINR(report.cardRepayments)} />
          <Row label="Into savings" value={formatINR(report.savings)} />
          <Row label="Into investments" value={formatINR(report.investments)} />
          <Row label="Set aside for goals" value={formatINR(report.earmarked)} />
          {report.moneyBack > 0 && (
            <Row label="Paid back to you" value={formatINR(report.moneyBack)} />
          )}
          <div className="my-2 border-t border-line" />
          <Row
            strong
            label="Net cash flow"
            hint="Change in your bank and cash balances"
            value={formatINR(report.netCashFlow, { sign: true })}
          />
          {report.adjustments !== 0 && (
            <Row
              label="Balance adjustments"
              value={formatINR(report.adjustments, { sign: true })}
            />
          )}
          <Row
            strong
            label={month === monthOf(today) ? 'Balance now' : 'Closing balance'}
            value={formatINR(report.closingBalance)}
          />
        </dl>
      </Card>

      <Card>
        <SectionTitle>Income and spending</SectionTitle>
        <TrendChart
          points={trend.map((r) => ({
            key: r.month,
            label: formatMonthShort(r.month),
            income: r.income,
            spending: r.expenses,
          }))}
          selected={month}
          onSelect={go}
        />
        <details className="mt-3 text-sm">
          <summary className="min-h-11 content-center font-medium text-primary">
            View as a table
          </summary>
          <table className="w-full tabular-nums">
            <thead className="text-left text-xs text-muted">
              <tr>
                <th className="py-1 font-medium">Month</th>
                <th className="text-right font-medium">Income</th>
                <th className="text-right font-medium">Spending</th>
                <th className="text-right font-medium">Closing</th>
              </tr>
            </thead>
            <tbody>
              {trend.map((r) => (
                <tr key={r.month} className="border-t border-line">
                  <td className="py-2">{formatMonthShort(r.month)}</td>
                  <td className="text-right">{formatINR(r.income)}</td>
                  <td className="text-right">{formatINR(r.expenses)}</td>
                  <td className="text-right">{formatINR(r.closingBalance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </Card>

      <Card>
        <SectionTitle>Spending by category</SectionTitle>
        {report.byCategory.length ? (
          <BarList
            rows={report.byCategory.map((row) => ({
              key: row.categoryId,
              label: categoryName(row.categoryId),
              value: row.amount,
            }))}
          />
        ) : (
          <p className="text-sm text-muted">No spending recorded for this month.</p>
        )}
      </Card>

      {budget && (
        <Card>
          <SectionTitle>Budget and actual</SectionTitle>
          <ul className="space-y-4">
            {budget.envelopes.map(({ envelope, spent, available, percent, level }) => (
              <li key={envelope.id}>
                <div className="mb-1.5 flex justify-between gap-3 text-sm">
                  <span>{envelope.name}</span>
                  <span className="whitespace-nowrap tabular-nums">
                    {formatINR(spent)} / {formatINR(available)}
                  </span>
                </div>
                <ProgressBar
                  label={`${envelope.name} used`}
                  percent={percent}
                  tone={LEVEL_TONE[level]}
                />
              </li>
            ))}
          </ul>
        </Card>
      )}
      {goals.length > 0 && (
        <Card>
          <SectionTitle>Savings progress today</SectionTitle>
          <ul className="space-y-4">
            {goals.map(({ goal, saved, percent }) => (
              <li key={goal.id}>
                <div className="mb-1.5 flex justify-between gap-3 text-sm">
                  <span>{goal.name}</span>
                  <span className="whitespace-nowrap tabular-nums">
                    {formatINR(saved)} / {formatINR(goal.target!)}
                  </span>
                </div>
                <ProgressBar label={goal.name} percent={percent!} />
              </li>
            ))}
          </ul>
        </Card>
      )}
    </Page>
  );
}
