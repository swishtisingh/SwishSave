import { describe, expect, it } from 'vitest';
import {
  addMonthsToKey,
  dateInMonth,
  daysBetween,
  isISODate,
  nextDayOfMonth,
} from '@/domain/dates';
import { formatCompactINR, formatINR, parseRupees, percentOf, toAmountInput } from '@/domain/money';

describe('money', () => {
  it('parses rupees to exact paise', () => {
    expect(parseRupees('1,23,456.78')).toBe(12345678);
    expect(parseRupees('₹ 0.1')).toBe(10);
    expect(parseRupees('.05')).toBe(5);
    expect(parseRupees('1.15')).toBe(115); // 1.15 * 100 is 114.99999999999999 as a float
    expect(parseRupees('-250')).toBe(-25000);
    expect(Object.is(parseRupees('-0'), 0)).toBe(true);
  });
  it('rejects anything ambiguous', () => {
    for (const bad of ['', '.', '-', 'abc', '1.234', '1e5', '1.2.3', '99999999999999']) {
      expect(parseRupees(bad), bad).toBeNull();
    }
  });
  it('formats with Indian grouping', () => {
    expect(formatINR(15000000)).toBe('₹1,50,000');
    expect(formatINR(123456789)).toBe('₹12,34,567.89');
    expect(formatINR(-50005)).toBe('−₹500.05');
    expect(formatINR(100, { sign: true })).toBe('+₹1');
    expect(formatCompactINR(15000000)).toBe('₹1.5L');
  });
  it('round-trips through the input format', () => {
    for (const value of [0, 5, 10, 115, 12345678]) {
      expect(parseRupees(toAmountInput(value))).toBe(value);
    }
  });
  it('never rounds a percentage up to 100', () => {
    expect(percentOf(9999, 10000)).toBe(99);
    expect(percentOf(5, 0)).toBe(100);
    expect(percentOf(0, 0)).toBe(0);
  });
});

describe('dates', () => {
  it('validates real calendar dates', () => {
    expect(isISODate('2028-02-29')).toBe(true);
    for (const bad of ['2030-02-29', '2030-13-01', '2030-1-1', '', '0000-00-00']) {
      expect(isISODate(bad), bad).toBe(false);
    }
  });
  it('handles month ends and year boundaries', () => {
    expect(dateInMonth('2030-02', 31)).toBe('2030-02-28');
    expect(addMonthsToKey('2030-01', -1)).toBe('2029-12');
    expect(addMonthsToKey('2030-12', 1)).toBe('2031-01');
    expect(nextDayOfMonth(5, '2030-12-06')).toBe('2031-01-05');
    expect(daysBetween('2030-02-28', '2030-03-01')).toBe(1);
  });
});
