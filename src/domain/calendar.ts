import { billsUntil } from './bills';
import { latestStatement } from './cards';
import {
  dateInMonth,
  endOfMonth,
  monthOf,
  startOfMonth,
  type ISODate,
  type MonthKey,
} from './dates';
import { isCard } from './ledger';
import type { Paise } from './money';
import { expectedIncome } from './planner';
import type { AppData } from './schema';

export type CalendarEventType = 'income' | 'bill' | 'card' | 'subscription' | 'saving' | 'planned';

export interface CalendarEvent {
  id: string;
  type: CalendarEventType;
  date: ISODate;
  title: string;
  amount: Paise | null;
  done: boolean;
  /** Worked out from a card's usual dates; no statement recorded yet. */
  predicted: boolean;
}

export function calendarEvents(data: AppData, month: MonthKey, today: ISODate): CalendarEvent[] {
  const from = startOfMonth(month);
  const to = endOfMonth(month);
  const inMonth = (date: ISODate) => date >= from && date <= to;
  const events: CalendarEvent[] = [];

  for (const bill of billsUntil(data, today, to)) {
    if (!inMonth(bill.dueDate)) continue;
    events.push({
      id: bill.key,
      type:
        bill.kind === 'card' || bill.kind === 'subscription' || bill.kind === 'planned'
          ? bill.kind
          : 'bill',
      date: bill.dueDate,
      title: bill.name,
      amount: bill.remaining || bill.amount,
      done: bill.status === 'paid' || bill.status === 'closed',
      predicted: false,
    });
  }

  for (const card of data.accounts.filter(isCard)) {
    if (card.archived || month < monthOf(today)) continue;
    const due = dateInMonth(month, card.dueDay);
    const statement = latestStatement(data.statements, card.id, today);
    const known = statement !== null && monthOf(statement.dueDate) === month;
    if (!known && due >= today) {
      events.push({
        id: `card-due:${card.id}`,
        type: 'card',
        date: due,
        title: `${card.name} due`,
        amount: null,
        done: false,
        predicted: true,
      });
    }
  }

  for (const item of expectedIncome(data, today, to)) {
    if (!inMonth(item.date)) continue;
    events.push({
      id: item.key,
      type: 'income',
      date: item.date,
      title: item.source.name,
      amount: item.amount,
      done: false,
      predicted: false,
    });
  }
  for (const tx of data.transactions) {
    if (!tx.link?.startsWith('inc:') || !inMonth(tx.date)) continue;
    events.push({
      id: tx.id,
      type: 'income',
      date: tx.date,
      title: tx.description,
      amount: tx.amount,
      done: true,
      predicted: false,
    });
  }

  for (const goal of data.goals) {
    if (!goal.contributionDay || month < monthOf(today)) continue;
    events.push({
      id: `goal:${goal.id}`,
      type: 'saving',
      date: dateInMonth(month, goal.contributionDay),
      title: goal.name,
      amount: goal.monthlyContribution || null,
      done: false,
      predicted: false,
    });
  }
  return events.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
}
