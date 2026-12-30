import type { CardAccount } from '@/domain/schema';

export const NETWORKS: { value: CardAccount['network']; label: string }[] = [
  { value: 'visa', label: 'Visa' },
  { value: 'mastercard', label: 'Mastercard' },
  { value: 'rupay', label: 'RuPay' },
  { value: 'amex', label: 'American Express' },
  { value: 'diners', label: 'Diners Club' },
  { value: 'other', label: 'Other' },
];

/** A starting point only. Rates differ by card, so the app asks for verification. */
export const DEFAULT_RATE_BPS = 375;

export const formatRate = (bps: number) => `${(bps / 100).toFixed(2)}%`;

/** Parses "3.75" (percent per month) into basis points without rounding surprises. */
export function parseRate(input: string): number | null {
  const match = /^(\d{1,2})(?:\.(\d{1,2}))?$/.exec(input.trim());
  if (!match) return null;
  const bps = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return bps <= 2000 ? bps : null;
}
