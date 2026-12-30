import type { Bill, BillStatus } from '@/domain/bills';
import type { Frequency, Obligation } from '@/domain/schema';
import type { Tone } from '@/ui/layout';

const STATUS: Record<BillStatus, { label: string; tone: Tone }> = {
  paid: { label: 'Paid', tone: 'good' },
  closed: { label: 'Skipped', tone: 'neutral' },
  overdue: { label: 'Overdue', tone: 'danger' },
  partial: { label: 'Part paid', tone: 'warn' },
  due_soon: { label: 'Due soon', tone: 'warn' },
  upcoming: { label: 'Upcoming', tone: 'neutral' },
};
export const billStatus = (bill: Bill) => STATUS[bill.status];

export const FREQUENCIES: { value: Frequency; label: string }[] = [
  { value: 'monthly', label: 'Every month' },
  { value: 'weekly', label: 'Every week' },
  { value: 'quarterly', label: 'Every 3 months' },
  { value: 'yearly', label: 'Every year' },
  { value: 'once', label: 'Just once' },
];

export const BILL_KINDS: { value: Obligation['kind']; label: string }[] = [
  { value: 'bill', label: 'Bill' },
  { value: 'rent', label: 'Rent' },
  { value: 'subscription', label: 'Subscription' },
  { value: 'planned', label: 'Planned purchase' },
];
