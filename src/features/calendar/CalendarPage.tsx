import {
  ArrowDownLeft,
  CreditCard,
  PiggyBank,
  ReceiptText,
  Repeat,
  ShoppingBag,
  type LucideIcon,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '@/app/context';
import { currentBills, DUE_SOON_DAYS, isOpen } from '@/domain/bills';
import { calendarEvents, type CalendarEventType } from '@/domain/calendar';
import {
  addDays,
  dateInMonth,
  dayOf,
  daysInMonth,
  formatWeekday,
  monthOf,
  startOfMonth,
  weekdayIndex,
} from '@/domain/dates';
import { formatINR, sumBy } from '@/domain/money';
import { cx } from '@/ui/cx';
import { Badge, Card, MonthNav, Notice, Page, SectionTitle, TextLink } from '@/ui/layout';

const TYPES: Record<CalendarEventType, { label: string; icon: LucideIcon; dot: string }> = {
  income: { label: 'Income', icon: ArrowDownLeft, dot: 'bg-chart-in' },
  bill: { label: 'Bill', icon: ReceiptText, dot: 'bg-chart-out' },
  card: { label: 'Credit card', icon: CreditCard, dot: 'bg-danger' },
  subscription: { label: 'Subscription', icon: Repeat, dot: 'bg-chart-out' },
  saving: { label: 'Saving', icon: PiggyBank, dot: 'bg-sage' },
  planned: { label: 'Planned purchase', icon: ShoppingBag, dot: 'bg-chart-out' },
};

export default function CalendarPage() {
  const { data, today } = useApp();
  const [month, setMonth] = useState(() => monthOf(today));
  const [selected, setSelected] = useState<string | null>(null);
  const events = useMemo(() => calendarEvents(data, month, today), [data, month, today]);
  const dueSoon = currentBills(data, today).filter(
    (bill) => isOpen(bill) && bill.dueDate <= addDays(today, DUE_SOON_DAYS),
  );
  const listed = selected ? events.filter((event) => event.date === selected) : events;

  return (
    <Page title="Calendar" back="/more" action={<TextLink to="/bills">Edit bills</TextLink>}>
      {dueSoon.length > 0 && (
        <Notice tone="warn">
          <strong>
            {dueSoon.length === 1 ? '1 payment' : `${dueSoon.length} payments`},{' '}
            {formatINR(sumBy(dueSoon, (b) => b.remaining))} in total
          </strong>
          , overdue or due within {DUE_SOON_DAYS} days.
        </Notice>
      )}
      <MonthNav
        month={month}
        onChange={(next) => {
          setMonth(next);
          setSelected(null);
        }}
      />
      <Card>
        <div aria-hidden className="grid grid-cols-7 text-center text-xs font-medium text-muted">
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day, index) => (
            <span key={index} className="py-1">
              {day}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-y-1">
          {Array.from({ length: daysInMonth(month) }, (_, index) => {
            const date = dateInMonth(month, index + 1);
            const own = events.filter((event) => event.date === date);
            const isSelected = selected === date;
            return (
              <button
                key={date}
                type="button"
                aria-pressed={isSelected}
                aria-label={`${formatWeekday(date)}, ${own.length ? own.map((e) => e.title).join(', ') : 'nothing due'}`}
                onClick={() => setSelected(isSelected ? null : date)}
                style={
                  index === 0 ? { gridColumnStart: weekdayIndex(startOfMonth(month)) + 1 } : {}
                }
                className={cx(
                  'mx-auto flex size-11 flex-col items-center justify-center rounded-full text-sm',
                  isSelected && 'bg-primary text-on-primary',
                  !isSelected && date === today && 'bg-sage-soft font-bold text-primary',
                )}
              >
                {dayOf(date)}
                <span className="mt-0.5 flex h-1.5 gap-0.5">
                  {[...new Set(own.map((event) => TYPES[event.type].dot))].map((dot) => (
                    <span key={dot} className={cx('size-1.5 rounded-full', dot)} />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </Card>
      <Card>
        <SectionTitle>{selected ? formatWeekday(selected) : 'This month'}</SectionTitle>
        {listed.length ? (
          <ul className="divide-y divide-line">
            {listed.map((event) => {
              const type = TYPES[event.type];
              const Icon = type.icon;
              return (
                <li key={event.id} className="flex min-h-14 items-center gap-3 py-2">
                  <Icon size={20} aria-hidden className="shrink-0 text-primary" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{event.title}</span>
                    <span className="text-xs text-muted">
                      {formatWeekday(event.date)}, {type.label.toLowerCase()}
                      {event.predicted && ', usual date'}
                    </span>
                  </span>
                  <span className="text-right text-sm">
                    {event.amount !== null && (
                      <span className="block font-semibold tabular-nums">
                        {formatINR(event.amount)}
                      </span>
                    )}
                    {event.done && <Badge tone="good">Done</Badge>}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-muted">Nothing scheduled.</p>
        )}
      </Card>
      <p className="px-2 text-center text-xs text-muted">
        Reminders appear inside the app only. SwishSave doesn't send notifications.
      </p>
    </Page>
  );
}
