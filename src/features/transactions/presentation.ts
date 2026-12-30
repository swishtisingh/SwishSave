import {
  ArrowDownLeft,
  ArrowLeftRight,
  Bus,
  CreditCard,
  Droplets,
  Dumbbell,
  Flame,
  Gift,
  HandCoins,
  Heart,
  HeartPulse,
  House,
  Apple,
  LampDesk,
  Percent,
  PiggyBank,
  Popcorn,
  Repeat,
  Scale,
  Scissors,
  Shirt,
  ShoppingBag,
  ShoppingBasket,
  Shapes,
  Sofa,
  Undo2,
  Utensils,
  Wifi,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { categoryName, type CategoryId } from '@/domain/categories';
import type { Account, PaymentMethod, Transaction, TransactionKind } from '@/domain/schema';

export const CATEGORY_ICONS: Record<CategoryId, LucideIcon> = {
  rent: House,
  furniture: Sofa,
  groceries: ShoppingBasket,
  fruits_protein: Apple,
  office_travel: Bus,
  eating_out: Utensils,
  electricity: Zap,
  internet: Wifi,
  gas: Flame,
  water: Droplets,
  medical: HeartPulse,
  personal_care: Scissors,
  clothing: Shirt,
  shopping: ShoppingBag,
  gifts: Gift,
  gym: Dumbbell,
  subscriptions: Repeat,
  household_setup: LampDesk,
  entertainment: Popcorn,
  parents: Heart,
  miscellaneous: Shapes,
};

export const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'upi', label: 'UPI' },
  { value: 'debit_card', label: 'Debit card' },
  { value: 'credit_card', label: 'Credit card' },
  { value: 'net_banking', label: 'Net banking' },
  { value: 'cash', label: 'Cash' },
  { value: 'auto_debit', label: 'Auto-debit' },
];
export const methodLabel = (method: PaymentMethod) =>
  PAYMENT_METHODS.find((m) => m.value === method)!.label;

/** Methods that make sense for an account, most likely first. */
export function methodsFor(account: Account | undefined): PaymentMethod[] {
  if (account?.kind === 'card') return ['credit_card'];
  if (account?.kind === 'cash') return ['cash'];
  return ['upi', 'debit_card', 'net_banking', 'auto_debit'];
}

export const KIND_LABELS: Record<TransactionKind, string> = {
  expense: 'Expense',
  refund: 'Refund',
  income: 'Income',
  money_back: 'Money back',
  transfer: 'Transfer',
  card_payment: 'Card repayment',
  card_charge: 'Card charge',
  adjustment: 'Balance adjustment',
  earmark: 'Set aside',
};

const KIND_ICONS: Record<Exclude<TransactionKind, 'expense'>, LucideIcon> = {
  refund: Undo2,
  income: ArrowDownLeft,
  money_back: HandCoins,
  transfer: ArrowLeftRight,
  card_payment: CreditCard,
  card_charge: Percent,
  adjustment: Scale,
  earmark: PiggyBank,
};

export const iconFor = (tx: Transaction): LucideIcon =>
  tx.kind === 'expense' ? CATEGORY_ICONS[tx.categoryId] : KIND_ICONS[tx.kind];

/** How the amount reads: out, in, or neutral when no net money moved. */
export function flowOf(tx: Transaction): 'in' | 'out' | 'neutral' {
  switch (tx.kind) {
    case 'expense':
    case 'card_charge':
      return 'out';
    case 'refund':
    case 'income':
    case 'money_back':
      return 'in';
    case 'adjustment':
      return tx.direction === 'increase' ? 'in' : 'out';
    default:
      return 'neutral';
  }
}

/** What the user called it, or the most useful name we can give it. */
export const titleOf = (tx: Transaction): string =>
  tx.description || (tx.kind === 'expense' ? categoryName(tx.categoryId) : KIND_LABELS[tx.kind]);

export function describe(tx: Transaction, accountName: (id: string) => string): string {
  switch (tx.kind) {
    case 'expense':
      return `${categoryName(tx.categoryId)} · ${accountName(tx.accountId)}`;
    case 'refund':
      return `Refund, ${categoryName(tx.categoryId)} · ${accountName(tx.accountId)}`;
    case 'transfer':
      return `${accountName(tx.fromAccountId)} → ${accountName(tx.toAccountId)}`;
    case 'card_payment':
      return `${accountName(tx.fromAccountId)} → ${accountName(tx.cardId)}`;
    case 'card_charge':
      return `Card charge · ${accountName(tx.cardId)}`;
    case 'income':
    case 'money_back':
    case 'adjustment':
      return `${KIND_LABELS[tx.kind]} · ${accountName(tx.accountId)}`;
    case 'earmark':
      return 'Stays in your bank account';
  }
}
