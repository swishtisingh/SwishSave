import { Gift, Heart, HeartPulse, Sprout, Target, Umbrella, type LucideIcon } from 'lucide-react';
import type { Goal } from '@/domain/schema';

export interface GoalTemplate {
  template: Goal['template'];
  name: string;
  icon: LucideIcon;
  hint: string;
  target: number | null;
  milestone: number | null;
  monthlyContribution: number;
}

export const GOAL_TEMPLATES: GoalTemplate[] = [
  {
    template: 'emergency',
    name: 'Emergency fund',
    icon: Umbrella,
    hint: 'First milestone ₹50,000, then ₹1,50,000.',
    target: 1_50_000_00,
    milestone: 50_000_00,
    monthlyContribution: 0,
  },
  {
    template: 'marriage',
    name: 'Marriage fund',
    icon: Heart,
    hint: 'Set your own target and date.',
    target: null,
    milestone: null,
    monthlyContribution: 0,
  },
  {
    template: 'parents',
    name: "Parents' gift fund",
    icon: Gift,
    hint: 'A little each month.',
    target: null,
    milestone: null,
    monthlyContribution: 0,
  },
  {
    template: 'medical',
    name: 'Medical emergency fund',
    icon: HeartPulse,
    hint: 'Set your own target.',
    target: null,
    milestone: null,
    monthlyContribution: 0,
  },
  {
    template: 'investment',
    name: 'Investments',
    icon: Sprout,
    hint: 'A monthly SIP of ₹25,000.',
    target: null,
    milestone: null,
    monthlyContribution: 25_000_00,
  },
  {
    template: 'custom',
    name: 'Something else',
    icon: Target,
    hint: 'Any goal you like.',
    target: null,
    milestone: null,
    monthlyContribution: 0,
  },
];

export const goalTemplate = (template: Goal['template']) =>
  GOAL_TEMPLATES.find((t) => t.template === template)!;
