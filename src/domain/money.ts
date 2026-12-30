/**
 * All money is held as integer paise. Rupee decimals exist only at the edges:
 * when parsing what someone typed, and when formatting for display.
 */
export type Paise = number;

/** ₹1,000 crore. Keeps every sum far inside Number.MAX_SAFE_INTEGER. */
export const MAX_AMOUNT: Paise = 1_000_00_00_000_00;

/** Parses "1,23,456.7" into paise without floating-point maths. Null when invalid. */
export function parseRupees(input: string): Paise | null {
  const cleaned = input.replace(/[₹,\s]/g, '');
  const match = /^(-?)(\d*)(?:\.(\d{0,2}))?$/.exec(cleaned);
  if (!match) return null;
  const [, sign, whole = '', fraction = ''] = match;
  if (whole === '' && fraction === '') return null;
  if (whole.length > 13) return null;
  const value = Number(whole || '0') * 100 + Number(fraction.padEnd(2, '0'));
  if (value > MAX_AMOUNT) return null;
  return sign && value !== 0 ? -value : value;
}

const rupeeFormat = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

/** Formats with Indian digit grouping. Paise appear only when they are non-zero. */
export function formatINR(paise: Paise, options: { sign?: boolean } = {}): string {
  const absolute = Math.abs(paise);
  const fraction = absolute % 100;
  const whole = rupeeFormat.format((absolute - fraction) / 100);
  const prefix = paise < 0 ? '−' : options.sign && paise > 0 ? '+' : '';
  return `${prefix}₹${whole}${fraction ? `.${String(fraction).padStart(2, '0')}` : ''}`;
}

/** Short axis labels such as ₹20K, ₹1.5L and ₹2Cr. For display only. */
export function formatCompactINR(paise: Paise): string {
  const rupees = Math.abs(paise) / 100;
  const sign = paise < 0 ? '−' : '';
  const short = (value: number, unit: string) =>
    `${sign}₹${value.toFixed(value < 10 ? 1 : 0).replace(/\.0$/, '')}${unit}`;
  if (rupees >= 1_00_00_000) return short(rupees / 1_00_00_000, 'Cr');
  if (rupees >= 1_00_000) return short(rupees / 1_00_000, 'L');
  if (rupees >= 1_000) return short(rupees / 1_000, 'K');
  return `${sign}₹${Math.round(rupees)}`;
}

/** Plain text for pre-filling an amount field, e.g. 1250050 -> "12500.50". */
export function toAmountInput(paise: Paise): string {
  const absolute = Math.abs(paise);
  const fraction = absolute % 100;
  const whole = String((absolute - fraction) / 100);
  return `${paise < 0 ? '-' : ''}${whole}${fraction ? `.${String(fraction).padStart(2, '0')}` : ''}`;
}

export const sum = (values: Iterable<Paise>): Paise => {
  let total = 0;
  for (const value of values) total += value;
  return total;
};

export const sumBy = <T>(items: Iterable<T>, pick: (item: T) => Paise): Paise => {
  let total = 0;
  for (const item of items) total += pick(item);
  return total;
};

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

/** Whole percentage, rounded down so 99.9% never reads as 100%. */
export const percentOf = (part: Paise, whole: Paise): number =>
  whole <= 0 ? (part > 0 ? 100 : 0) : Math.floor((part * 100) / whole);
