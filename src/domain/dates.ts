/** Calendar dates are plain "YYYY-MM-DD" strings, so time zones cannot shift them. */
export type ISODate = string;
export type MonthKey = string;

const DAY_MS = 86_400_000;
const pad = (value: number) => String(value).padStart(2, '0');

const parts = (date: ISODate): [number, number, number] => [
  Number(date.slice(0, 4)),
  Number(date.slice(5, 7)),
  Number(date.slice(8, 10)),
];
const toUTC = (date: ISODate) => {
  const [year, month, day] = parts(date);
  return Date.UTC(year, month - 1, day);
};
const fromUTC = (ms: number): ISODate => new Date(ms).toISOString().slice(0, 10);

/** Today in the device's own time zone. */
export function todayISO(now: Date = new Date()): ISODate {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function isISODate(value: string): boolean {
  if (!/^(19|20|21)\d{2}-\d{2}-\d{2}$/.test(value)) return false;
  const ms = toUTC(value);
  return !Number.isNaN(ms) && fromUTC(ms) === value;
}

export const isMonthKey = (value: string): boolean => isISODate(`${value}-01`);

export const monthOf = (date: ISODate): MonthKey => date.slice(0, 7);
export const dayOf = (date: ISODate): number => parts(date)[2];
export const addDays = (date: ISODate, days: number): ISODate =>
  fromUTC(toUTC(date) + days * DAY_MS);
/** Days from `from` to `to`; negative when `to` is earlier. */
export const daysBetween = (from: ISODate, to: ISODate): number =>
  Math.round((toUTC(to) - toUTC(from)) / DAY_MS);

export function daysInMonth(month: MonthKey): number {
  return new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
}

export function addMonthsToKey(month: MonthKey, count: number): MonthKey {
  const index = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + count;
  return `${Math.floor(index / 12)}-${pad((index % 12) + 1)}`;
}

/** The given day in a month, pulled back to the last day when the month is shorter. */
export const dateInMonth = (month: MonthKey, day: number): ISODate =>
  `${month}-${pad(Math.min(Math.max(day, 1), daysInMonth(month)))}`;

export const startOfMonth = (month: MonthKey): ISODate => `${month}-01`;
export const endOfMonth = (month: MonthKey): ISODate => dateInMonth(month, 31);

/** First date on or after `from` that falls on the given day of the month. */
export function nextDayOfMonth(day: number, from: ISODate): ISODate {
  const candidate = dateInMonth(monthOf(from), day);
  return candidate >= from ? candidate : dateInMonth(addMonthsToKey(monthOf(from), 1), day);
}

/** Monday = 0 … Sunday = 6. */
export const weekdayIndex = (date: ISODate): number => (new Date(toUTC(date)).getUTCDay() + 6) % 7;

const format = (options: Intl.DateTimeFormatOptions) => {
  const formatter = new Intl.DateTimeFormat('en-IN', { ...options, timeZone: 'UTC' });
  return (date: ISODate) => formatter.format(toUTC(date));
};
export const formatDay = format({ day: 'numeric', month: 'short' });
export const formatFullDate = format({ day: 'numeric', month: 'short', year: 'numeric' });
export const formatWeekday = format({ weekday: 'long', day: 'numeric', month: 'short' });
const monthLong = format({ month: 'long', year: 'numeric' });
const monthShort = format({ month: 'short' });
export const formatMonth = (month: MonthKey) => monthLong(startOfMonth(month));
export const formatMonthShort = (month: MonthKey) => monthShort(startOfMonth(month));

export function formatRelativeDay(date: ISODate, today: ISODate): string {
  const days = daysBetween(today, date);
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days === -1) return 'yesterday';
  return days > 0 ? `in ${days} days` : `${-days} days ago`;
}
