import { createElement } from 'react';
import { useApp } from '@/app/context';
import { formatINR } from '@/domain/money';
import type { Transaction } from '@/domain/schema';
import { cx } from '@/ui/cx';
import { describe, flowOf, iconFor, titleOf } from './presentation';

export function TransactionRow({ tx, onOpen }: { tx: Transaction; onOpen: () => void }) {
  const { data } = useApp();
  const flow = flowOf(tx);
  const detail = describe(tx, (id) => data.accounts.find((a) => a.id === id)?.name ?? 'Account');
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full items-center gap-3 py-2.5 text-left"
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-sage-soft text-primary">
        {createElement(iconFor(tx), { size: 18, 'aria-hidden': true })}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{titleOf(tx)}</span>
        <span className="block truncate text-xs text-muted">{detail}</span>
      </span>
      <span
        className={cx(
          'font-semibold tabular-nums',
          flow === 'in' && 'text-primary',
          flow === 'neutral' && 'text-muted',
        )}
      >
        {formatINR(flow === 'out' ? -tx.amount : tx.amount, { sign: flow === 'in' })}
      </span>
    </button>
  );
}
