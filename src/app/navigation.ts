import {
  CalendarDays,
  ChartColumn,
  CreditCard,
  House,
  Landmark,
  LayoutGrid,
  List,
  PiggyBank,
  ReceiptText,
  Settings,
  Target,
  WalletCards,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  description?: string;
}

/** Bottom tab bar on phones; the add button sits between the second and third. */
export const TABS: NavItem[] = [
  { to: '/', label: 'Home', icon: House },
  { to: '/activity', label: 'Activity', icon: List },
  { to: '/budget', label: 'Budget', icon: PiggyBank },
  { to: '/more', label: 'More', icon: LayoutGrid },
];

/** Listed on the More page, and in the sidebar on wide screens. */
export const TOOLS: NavItem[] = [
  {
    to: '/bills',
    label: 'Bills',
    icon: ReceiptText,
    description: 'Set money aside and pay on time',
  },
  {
    to: '/cards',
    label: 'Credit cards',
    icon: CreditCard,
    description: 'Statements, dues and interest',
  },
  {
    to: '/planner',
    label: 'Salary planner',
    icon: WalletCards,
    description: 'Give every rupee a job',
  },
  {
    to: '/goals',
    label: 'Savings goals',
    icon: Target,
    description: 'Emergency fund, marriage and more',
  },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays, description: 'What is due, and when' },
  { to: '/reports', label: 'Reports', icon: ChartColumn, description: 'Where your money went' },
  {
    to: '/accounts',
    label: 'Accounts',
    icon: Landmark,
    description: 'Balances and reconciliation',
  },
  {
    to: '/settings',
    label: 'Settings and backup',
    icon: Settings,
    description: 'Privacy, theme and your data',
  },
];
