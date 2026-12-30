import { addDays, addMonthsToKey, dateInMonth, dayOf, monthOf, type ISODate } from './dates';
import type { Frequency } from './schema';

export interface Schedule {
  frequency: Frequency;
  startDate: ISODate;
  endDate: ISODate | null;
}

const MONTH_STEP = { monthly: 1, quarterly: 3, yearly: 12 } as const;

/**
 * Dates of a schedule within [from, to]. Each date is worked out from the start
 * date rather than the previous one, so a bill due on the 31st returns to the
 * 31st after February.
 */
export function occurrencesBetween(schedule: Schedule, from: ISODate, to: ISODate): ISODate[] {
  const { frequency, startDate, endDate } = schedule;
  const last = endDate && endDate < to ? endDate : to;
  const dates: ISODate[] = [];
  for (let index = 0; index < 5000; index++) {
    const date =
      frequency === 'once' || index === 0
        ? startDate
        : frequency === 'weekly'
          ? addDays(startDate, index * 7)
          : dateInMonth(
              addMonthsToKey(monthOf(startDate), index * MONTH_STEP[frequency]),
              dayOf(startDate),
            );
    if (date > last) break;
    if (date >= from) dates.push(date);
    if (frequency === 'once') break;
  }
  return dates;
}

export const obligationKey = (id: string, date: ISODate) => `obl:${id}:${date}`;
export const incomeKey = (id: string, date: ISODate) => `inc:${id}:${date}`;
export const statementKey = (id: string) => `stmt:${id}`;
