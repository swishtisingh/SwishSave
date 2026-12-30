import { ChevronLeft, ChevronRight, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { addMonthsToKey, formatMonth, type MonthKey } from '@/domain/dates';
import { IconButton } from './Button';
import { cx } from './cx';

export function Page({
  title,
  back,
  action,
  children,
}: {
  title: string;
  back?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="page mx-auto w-full max-w-3xl space-y-4 px-4 pt-3 pb-8">
      <header className="flex min-h-12 items-center gap-1">
        {back && (
          <Link
            to={back}
            aria-label="Back"
            className="-ml-2 grid size-11 place-items-center rounded-full text-primary"
          >
            <ChevronLeft aria-hidden />
          </Link>
        )}
        <h1 className="flex-1 text-[1.75rem] leading-tight font-bold tracking-tight">{title}</h1>
        {action}
      </header>
      {children}
    </div>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <section className={cx('rounded-card bg-surface p-4 shadow-card', className)}>
      {children}
    </section>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2 flex min-h-8 items-center justify-between gap-3">
      <h2 className="font-semibold">{children}</h2>
      {action}
    </div>
  );
}

export const TextLink = ({ to, children }: { to: string; children: ReactNode }) => (
  <Link to={to} className="-my-2 py-2 text-sm font-semibold text-primary">
    {children}
  </Link>
);

export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
}: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <Card className="flex flex-col items-center px-6 py-10 text-center">
      <span className="mb-4 grid size-16 place-items-center rounded-full bg-sage-soft text-primary">
        <Icon size={28} aria-hidden />
      </span>
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-1 mb-5 max-w-xs text-sm text-muted">{children}</p>
      {action}
    </Card>
  );
}

export function MonthNav({
  month,
  onChange,
}: {
  month: MonthKey;
  onChange: (month: MonthKey) => void;
}) {
  return (
    <div className="flex items-center justify-between rounded-full bg-surface shadow-card">
      <IconButton label="Previous month" onClick={() => onChange(addMonthsToKey(month, -1))}>
        <ChevronLeft size={20} />
      </IconButton>
      <span aria-live="polite" className="font-semibold">
        {formatMonth(month)}
      </span>
      <IconButton label="Next month" onClick={() => onChange(addMonthsToKey(month, 1))}>
        <ChevronRight size={20} />
      </IconButton>
    </div>
  );
}

const TONES = {
  neutral: 'bg-sunken text-muted',
  good: 'bg-sage-soft text-primary',
  warn: 'bg-gold-soft text-gold',
  danger: 'bg-danger-soft text-danger',
} as const;
export type Tone = keyof typeof TONES;

export const Badge = ({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) => (
  <span
    className={cx(
      'inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap',
      TONES[tone],
    )}
  >
    {children}
  </span>
);

export const Notice = ({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) => (
  <div
    className={cx('rounded-2xl px-4 py-3 text-sm', TONES[tone], tone === 'neutral' && 'text-ink')}
  >
    {children}
  </div>
);

/** Label and value on one line; the building block for every summary. */
export function Row({
  label,
  value,
  strong,
  hint,
}: {
  label: ReactNode;
  value: ReactNode;
  strong?: boolean;
  hint?: string;
}) {
  return (
    <div
      className={cx('flex items-baseline justify-between gap-4 py-1.5', strong && 'font-semibold')}
    >
      <dt className={strong ? '' : 'text-muted'}>
        {label}
        {hint && <span className="block text-xs font-normal text-muted">{hint}</span>}
      </dt>
      <dd className="text-right tabular-nums">{value}</dd>
    </div>
  );
}
