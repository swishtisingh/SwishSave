import {
  CalendarClock,
  ChevronDown,
  CircleAlert,
  CircleCheck,
  Download,
  TriangleAlert,
} from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router';
import { useApp } from '@/app/context';
import { isOpen } from '@/domain/bills';
import { daysBetween, formatDay, formatRelativeDay } from '@/domain/dates';
import { newestFirst } from '@/domain/ledger';
import { formatINR } from '@/domain/money';
import { buildOverview, type HealthLevel } from '@/domain/overview';
import { cx } from '@/ui/cx';
import { Badge, Card, Notice, Row, SectionTitle, TextLink } from '@/ui/layout';
import { ProgressRing } from '@/ui/progress';
import { billStatus } from '../bills/presentation';
import { LEVEL_TONE } from '../budget/presentation';
import { backupIsDue } from '../settings/backup';
import { TransactionRow } from '../transactions/TransactionRow';

const HEALTH = {
  on_track: { label: 'On track', icon: CircleCheck, className: 'bg-sage-soft text-primary' },
  careful: { label: 'Be careful', icon: TriangleAlert, className: 'bg-gold-soft text-gold' },
  action: { label: 'Action required', icon: CircleAlert, className: 'bg-danger-soft text-danger' },
} satisfies Record<HealthLevel, unknown>;

const greeting = (hour: number) =>
  hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

export function DashboardPage() {
  const { data, settings, today, openEntry } = useApp();
  const o = useMemo(() => buildOverview(data, today), [data, today]);
  const health = HEALTH[o.health.level];
  const HealthIcon = health.icon;
  const openBills = o.bills.filter(isOpen);
  const recent = useMemo(
    () => [...data.transactions].sort(newestFirst).slice(0, 4),
    [data.transactions],
  );

  return (
    <div className="page mx-auto w-full max-w-3xl space-y-4 px-4 pt-4 pb-8">
      <header>
        <p className="text-sm text-muted">{greeting(new Date().getHours())}</p>
        <h1 className="font-round text-[1.75rem] leading-tight font-bold tracking-tight">
          SwishSave
        </h1>
      </header>

      <section className="hero rounded-card p-5 shadow-lg">
        <h2 className="text-white/80">Safe to spend</h2>
        <p className="font-round text-5xl leading-tight font-bold tracking-tight">
          {formatINR(o.safe)}
        </p>
        {o.safe < 0 && (
          <p role="alert" className="mt-2 rounded-2xl bg-white/15 px-3 py-2 text-sm font-medium">
            Hold off on extra spending. Your cash doesn't cover what you've reserved and your
            buffer.
          </p>
        )}
        <dl className="mt-4 space-y-1.5 border-t border-white/20 pt-3 text-[0.9375rem]">
          <div className="flex justify-between">
            <dt className="text-white/80">Cash available now</dt>
            <dd className="font-semibold tabular-nums">{formatINR(o.available)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-white/80">Reserved</dt>
            <dd className="font-semibold tabular-nums">{formatINR(o.reserved && -o.reserved)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-white/80">Protected buffer</dt>
            <dd className="font-semibold tabular-nums">{formatINR(o.buffer && -o.buffer)}</dd>
          </div>
        </dl>
      </section>

      {o.unfunded > 0 && (
        <Link to="/bills" className="block">
          <Notice tone="warn">
            <strong>{formatINR(o.unfunded)}</strong> of bills due by {formatDay(o.unfundedUntil)}{' '}
            isn't set aside yet. After those, you'd have{' '}
            <strong>{formatINR(o.safeAfterBills)}</strong>.
          </Notice>
        </Link>
      )}

      <details className={cx('group rounded-card px-4 py-3', health.className)}>
        <summary className="flex min-h-9 list-none items-center gap-2.5 font-semibold [&::-webkit-details-marker]:hidden">
          <HealthIcon size={20} aria-hidden />
          <span className="flex-1">{health.label}</span>
          <span className="text-xs font-medium">Why</span>
          <ChevronDown size={18} aria-hidden className="transition group-open:rotate-180" />
        </summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink">
          {o.health.reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      </details>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <SectionTitle action={<TextLink to="/budget">Budget</TextLink>}>
            Spending this month
          </SectionTitle>
          {o.budget ? (
            <>
              <div className="flex items-center gap-4">
                <ProgressRing
                  label="Budget used"
                  percent={o.budget.percent}
                  tone={LEVEL_TONE[o.budget.level]}
                >
                  {o.budget.percent}%
                </ProgressRing>
                <dl className="flex-1 text-sm">
                  <Row label="Budget" value={formatINR(o.budget.available)} />
                  <Row label="Spent" value={formatINR(o.budget.spent)} />
                  <Row
                    strong
                    label={o.budget.remaining >= 0 ? 'Remaining' : 'Over by'}
                    value={formatINR(Math.abs(o.budget.remaining))}
                  />
                </dl>
              </div>
              {o.budget.outside !== 0 && (
                <p className="mt-2 text-xs text-muted">
                  Plus {formatINR(o.budget.outside)} outside your envelopes
                </p>
              )}
            </>
          ) : (
            <p className="text-sm text-muted">
              You haven't set a budget for this month. It takes one tap to start.
            </p>
          )}
        </Card>

        <Card className="border border-dashed border-sage bg-transparent! shadow-none!">
          <SectionTitle action={<TextLink to="/planner">Planner</TextLink>}>
            Expected income
          </SectionTitle>
          {o.income ? (
            <div className="flex items-start gap-3">
              <CalendarClock className="mt-1 shrink-0 text-muted" aria-hidden />
              <div>
                <p className="font-round text-2xl font-bold text-muted">
                  {formatINR(o.income.amount)}
                </p>
                <p className="text-sm">
                  {o.income.source.name}, {formatDay(o.income.date)} (
                  {formatRelativeDay(o.income.date, today)})
                </p>
                <p className="mt-1 text-xs text-muted">
                  {o.income.overdue
                    ? 'Has it arrived? Mark it received in the planner.'
                    : "Not in your account yet, so it isn't counted above."}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted">Add your salary to see when money is next due in.</p>
          )}
        </Card>
      </div>

      <Card>
        <SectionTitle action={<TextLink to="/bills">See all</TextLink>}>
          Upcoming bills
        </SectionTitle>
        {openBills.length ? (
          <ul className="divide-y divide-line">
            {openBills.slice(0, 4).map((bill) => {
              const status = billStatus(bill);
              return (
                <li key={bill.key} className="py-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="truncate font-medium">{bill.name}</span>
                    <span className="font-semibold tabular-nums">{formatINR(bill.remaining)}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-3 text-xs text-muted">
                    <span>
                      {formatDay(bill.dueDate)}. {formatINR(bill.reserved)} set aside,{' '}
                      {bill.needed ? `${formatINR(bill.needed)} needed` : 'fully covered'}
                    </span>
                    <Badge tone={status.tone}>{status.label}</Badge>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-muted">Nothing due in the next few weeks.</p>
        )}
      </Card>

      {data.accounts.some((a) => a.kind === 'card' && !a.archived) && (
        <Card>
          <SectionTitle action={<TextLink to="/cards">Cards</TextLink>}>
            Owed on credit cards
          </SectionTitle>
          <p className="font-round text-2xl font-bold">{formatINR(o.cardOutstanding)}</p>
          <p className="text-xs text-muted">
            Includes purchases not yet billed. Only money you've set aside for it is already
            subtracted above.
          </p>
        </Card>
      )}

      <Card>
        <SectionTitle action={<TextLink to="/activity">See all</TextLink>}>
          Recent activity
        </SectionTitle>
        {recent.length ? (
          <div className="divide-y divide-line">
            {recent.map((tx) => (
              <TransactionRow
                key={tx.id}
                tx={tx}
                onOpen={() => {
                  if (tx.kind === 'adjustment' || tx.kind === 'earmark') return;
                  openEntry({ mode: 'edit', transaction: tx });
                }}
              />
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted">Tap the plus button to record your first expense.</p>
        )}
      </Card>

      {backupIsDue(data, settings, today) && (
        <Link to="/settings" className="block">
          <Notice>
            <Download size={16} aria-hidden className="mr-2 inline align-[-3px] text-primary" />
            {settings.lastBackupAt
              ? `Your last backup was ${daysBetween(settings.lastBackupAt.slice(0, 10), today)} days ago.`
              : "You haven't made a backup yet."}{' '}
            Your data lives only on this device.{' '}
            <strong className="text-primary">Back up now</strong>
          </Notice>
        </Link>
      )}
    </div>
  );
}
