import { Landmark, Plus } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '@/app/context';
import { balancesAsOf, hasHistory, isCard } from '@/domain/ledger';
import { formatINR, toAmountInput } from '@/domain/money';
import type { AssetAccount } from '@/domain/schema';
import { groupBy } from '@/lib/groupBy';
import { newId, nowISO } from '@/lib/id';
import { Button, IconButton } from '@/ui/Button';
import { MoneyField, requireAmount, requireText, SelectField, TextField } from '@/ui/form';
import { Card, EmptyState, Notice, Page, SectionTitle } from '@/ui/layout';
import { FormSheet } from '@/ui/Sheet';

const KINDS: { value: AssetAccount['kind']; label: string; group: string; note: string }[] = [
  {
    value: 'bank',
    label: 'Bank account',
    group: 'Spending money',
    note: 'Counts towards safe to spend.',
  },
  {
    value: 'cash',
    label: 'Cash or wallet',
    group: 'Spending money',
    note: 'Counts towards safe to spend.',
  },
  { value: 'savings', label: 'Savings', group: 'Savings', note: 'Kept apart from safe to spend.' },
  {
    value: 'investment',
    label: 'Investments',
    group: 'Investments',
    note: 'Kept apart from savings and spending.',
  },
  {
    value: 'held',
    label: 'Deposit, or money lent',
    group: 'Held by others',
    note: 'Refundable money, such as a security deposit. Pay into it with a transfer, so it never counts as spending.',
  },
];

function AccountSheet({
  account,
  balance,
  onClose,
}: {
  account: AssetAccount | null;
  balance: number;
  onClose: () => void;
}) {
  const { data, today, actions, confirm, notify } = useApp();
  const [name, setName] = useState(account?.name ?? '');
  const [kind, setKind] = useState<AssetAccount['kind']>(account?.kind ?? 'bank');
  const [amount, setAmount] = useState(account ? toAmountInput(balance) : '');

  return (
    <FormSheet
      title={account ? 'Edit account' : 'New account'}
      onClose={onClose}
      onSubmit={async () => {
        const next: AssetAccount = {
          id: account?.id ?? newId(),
          name: requireText(name, 'a name'),
          kind,
          archived: false,
          createdAt: account?.createdAt ?? nowISO(),
        };
        const actual = amount
          ? requireAmount(amount, 'a balance', { allowZero: true, allowNegative: true })
          : 0;
        if (!account) await actions.addAccount(next, actual, today);
        else {
          await actions.saveAccount(next);
          await actions.reconcile(next.id, actual, today);
        }
        notify('Account saved');
      }}
    >
      <TextField label="Name" placeholder="Salary account" value={name} onChange={setName} />
      {account ? (
        <p className="text-sm text-muted">{KINDS.find((k) => k.value === kind)!.note}</p>
      ) : (
        <SelectField
          label="Type"
          value={kind}
          onChange={setKind}
          options={KINDS}
          hint={KINDS.find((k) => k.value === kind)!.note}
        />
      )}
      <MoneyField
        label={account ? 'Actual balance today' : 'Balance today'}
        inputMode={account ? 'text' : 'decimal'}
        value={amount}
        onChange={setAmount}
        hint={
          account
            ? 'Enter what your bank shows. Any difference is recorded as an adjustment, not as income or spending.'
            : undefined
        }
      />
      {account && (
        <Button
          variant="danger"
          className="w-full"
          onClick={async () => {
            const used = hasHistory(data, account.id);
            if (used && balance !== 0) {
              notify('Move the balance out before removing this account');
              return;
            }
            const confirmed = await confirm({
              title: `Remove ${account.name}?`,
              message: used
                ? 'The account will be hidden. Its history stays in your reports.'
                : 'This account and its opening balance will be deleted.',
              confirmLabel: 'Remove account',
            });
            if (!confirmed) return;
            await actions.removeAccount(account);
            onClose();
          }}
        >
          Remove account
        </Button>
      )}
    </FormSheet>
  );
}

export function AccountsPage() {
  const { data, today } = useApp();
  const [editing, setEditing] = useState<AssetAccount | 'new' | null>(null);
  const balances = balancesAsOf(data.transactions, today);
  const accounts = data.accounts.filter((a): a is AssetAccount => !isCard(a) && !a.archived);
  const groups = groupBy(accounts, (a) => KINDS.find((k) => k.value === a.kind)!.group);

  return (
    <Page
      title="Accounts"
      back="/more"
      action={
        <IconButton label="Add an account" onClick={() => setEditing('new')}>
          <Plus />
        </IconButton>
      }
    >
      {accounts.length === 0 ? (
        <EmptyState
          icon={Landmark}
          title="No accounts yet"
          action={<Button onClick={() => setEditing('new')}>Add an account</Button>}
        >
          Add your bank account with today's balance to get started.
        </EmptyState>
      ) : (
        <Notice>Tap an account to match its balance to what your bank shows.</Notice>
      )}
      {groups.map(([group, members]) => (
        <Card key={group}>
          <SectionTitle>{group}</SectionTitle>
          <ul className="divide-y divide-line">
            {members.map((account) => (
              <li key={account.id}>
                <button
                  type="button"
                  onClick={() => setEditing(account)}
                  className="flex min-h-14 w-full items-center justify-between gap-3 text-left"
                >
                  <span className="font-medium">{account.name}</span>
                  <span className="font-semibold tabular-nums">
                    {formatINR(balances.get(account.id) ?? 0)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      ))}
      {editing && (
        <AccountSheet
          account={editing === 'new' ? null : editing}
          balance={editing === 'new' ? 0 : (balances.get(editing.id) ?? 0)}
          onClose={() => setEditing(null)}
        />
      )}
    </Page>
  );
}
