import { Pencil, Trash2 } from 'lucide-react';
import { useApp } from '@/app/context';
import { categoryName } from '@/domain/categories';
import { formatFullDate } from '@/domain/dates';
import { formatINR } from '@/domain/money';
import type { Transaction } from '@/domain/schema';
import { Button } from '@/ui/Button';
import { Row } from '@/ui/layout';
import { FormSheet } from '@/ui/Sheet';
import { describe, KIND_LABELS, methodLabel, titleOf } from './presentation';

/** Details of one entry, with edit and delete. */
export function TransactionSheet({ tx, onClose }: { tx: Transaction; onClose: () => void }) {
  const { data, actions, openEntry, confirm, notify } = useApp();
  const editable = tx.kind !== 'adjustment' && tx.kind !== 'earmark';
  const hasPlan = data.allocationPlans.some((plan) => plan.id === tx.id);

  const remove = async () => {
    const confirmed = await confirm({
      title: 'Delete this entry?',
      message: hasPlan
        ? 'Balances will be recalculated, and the money its salary plan set aside will be released.'
        : 'Balances, budgets and reports will be recalculated.',
      confirmLabel: 'Delete',
    });
    if (!confirmed) return;
    const undo = await actions.deleteTransaction(tx.id);
    notify('Entry deleted', {
      label: 'Undo',
      run: () =>
        void undo().then(
          () => notify('Entry restored'),
          () => notify('Could not restore this entry'),
        ),
    });
    onClose();
  };

  return (
    <FormSheet
      title={KIND_LABELS[tx.kind]}
      submitLabel="Done"
      onSubmit={() => {}}
      onClose={onClose}
    >
      <div className="text-center">
        <p className="font-round text-4xl font-bold">{formatINR(tx.amount)}</p>
        <p className="mt-1 text-muted">{titleOf(tx)}</p>
      </div>
      <dl>
        <Row label="Date" value={formatFullDate(tx.date)} />
        {(tx.kind === 'expense' || tx.kind === 'refund') && (
          <Row label="Category" value={categoryName(tx.categoryId)} />
        )}
        {tx.kind === 'expense' && (
          <Row label="Payment method" value={methodLabel(tx.paymentMethod)} />
        )}
        <Row
          label="Details"
          value={describe(tx, (id) => data.accounts.find((a) => a.id === id)?.name ?? 'Account')}
        />
        {tx.notes && <Row label="Notes" value={tx.notes} />}
      </dl>
      <div className="grid grid-cols-2 gap-3">
        <Button variant="danger" onClick={() => void remove()}>
          <Trash2 size={18} aria-hidden /> Delete
        </Button>
        <Button
          variant="soft"
          disabled={!editable}
          onClick={() => {
            onClose();
            openEntry({ mode: 'edit', transaction: tx });
          }}
        >
          <Pencil size={18} aria-hidden /> Edit
        </Button>
      </div>
      {!editable && (
        <p className="text-center text-xs text-muted">
          This entry can't be edited. Delete it and record a new one instead.
        </p>
      )}
    </FormSheet>
  );
}
