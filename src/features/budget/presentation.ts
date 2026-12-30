import type { BudgetLevel } from '@/domain/budget';
import type { ProgressTone } from '@/ui/progress';

export const LEVEL_TONE: Record<BudgetLevel, ProgressTone> = {
  ok: 'good',
  watch: 'warn',
  near: 'warn',
  over: 'danger',
};
export const LEVEL_MESSAGE: Record<BudgetLevel, string | null> = {
  ok: null,
  watch: 'Over 75% used',
  near: 'Over 90% used',
  over: 'Over budget',
};
